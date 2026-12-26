import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { getAuthenticatedUser, MANAGER_AND_ABOVE_ROLES } from '@/lib/server/auth';
import type { ServiceType } from '@/lib/types';
import {
  HttpError,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
} from '@/lib/server/security';
import { getPhoneLast10, hasValidVoiceApiSecret } from '@/lib/server/voiceAi';

/**
 * Live Read-Only Knowledge & Pricing Catalog for Voice AI / WhatsApp Bot.
 * Authenticated via `x-voice-api-key` (or `Authorization: Bearer <VOICE_API_SECRET>`)
 * OR an active Manager/Admin session cookie.
 */
export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'voice:catalog', 180, 60_000);

    const apiKeyValid = hasValidVoiceApiSecret(request);
    if (!apiKeyValid) {
      const sessionUser = await getAuthenticatedUser(request);
      if (!sessionUser || !MANAGER_AND_ABOVE_ROLES.includes(sessionUser.role)) {
        throw new HttpError(
          401,
          'Valid Voice API key (x-voice-api-key) or authenticated Manager/Admin session required.',
          'VOICE_UNAUTHORIZED'
        );
      }
    }

    const dialedParam = request.nextUrl.searchParams.get('dialedNumber') || '';
    const dialedLast10 = getPhoneLast10(dialedParam);

    const [locationsRaw, seoNumbersRaw, servicesRaw, combosRaw] = await Promise.all([
      prisma.location.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.seoNumber.findMany({
        where: { active: true },
        include: { location: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.serviceItem.findMany({
        where: { active: true },
        orderBy: { price: 'asc' },
      }),
      prisma.comboPackage.findMany({
        where: { active: true },
        orderBy: { comboPrice: 'asc' },
      }),
    ]);

    const matchedSeo = dialedLast10
      ? seoNumbersRaw.find(
          (s) =>
            getPhoneLast10(s.publishedPhone) === dialedLast10 ||
            (s.virtualDid && getPhoneLast10(s.virtualDid) === dialedLast10)
        )
      : undefined;

    const matchedLoc = matchedSeo?.location || locationsRaw[0];
    const supportedServices = (
      matchedLoc && Array.isArray(matchedLoc.supportedServices)
        ? matchedLoc.supportedServices.filter(
            (s): s is ServiceType => s === 'BURIAL' || s === 'CREMATION'
          )
        : ['BURIAL', 'CREMATION']
    ) as ServiceType[];

    // Filter catalog items to what the matched branch actually supports
    const branchServices = servicesRaw
      .filter((srv) => {
        if (srv.category === 'BURIAL' || srv.category === 'MAINTENANCE') {
          return supportedServices.includes('BURIAL');
        }
        if (srv.category === 'CREMATION') {
          return supportedServices.includes('CREMATION');
        }
        return true;
      })
      .map((srv) => ({
        id: srv.id,
        name: srv.name,
        description: srv.description,
        priceInr: srv.price,
        category: srv.category,
        isSubscription: srv.isSubscription,
      }));

    const branchCombos = combosRaw
      .filter((cmb) => {
        if (cmb.category === 'BURIAL') return supportedServices.includes('BURIAL');
        if (cmb.category === 'CREMATION') return supportedServices.includes('CREMATION');
        return true;
      })
      .map((cmb) => ({
        id: cmb.id,
        packageName: cmb.packageName,
        description: cmb.description,
        originalPriceInr: cmb.totalOriginalPrice,
        comboPriceInr: cmb.comboPrice,
        savingsInr: cmb.savings,
        includesNamePlate: cmb.includesNamePlate,
        category: cmb.category,
      }));

    return jsonNoStore({
      brandName: 'Respectfully Pet Cremation / Peaceful Paws Memorial',
      matchedRoute: matchedLoc
        ? {
            seoNumberId: matchedSeo?.id ?? null,
            seoLabel: matchedSeo?.label ?? matchedLoc.name,
            seoSource: matchedSeo?.seoSource ?? 'Direct',
            locationId: matchedLoc.id,
            branchName: matchedLoc.name,
            branchCode: matchedLoc.code,
            branchAddress: matchedLoc.address,
            branchPhone: matchedLoc.phone,
            supportedServices,
            siteMapUrl: matchedSeo?.siteMapUrl ?? null,
            managerEscalationPhone: matchedSeo?.managerEscalationPhone ?? matchedLoc.phone,
            ambulanceDispatchPhone:
              matchedSeo?.ambulanceDispatchPhone ??
              matchedSeo?.managerEscalationPhone ??
              matchedLoc.phone,
            voiceMode: matchedSeo?.voiceMode ?? 'OWNER_GREETING_WHATSAPP',
          }
        : null,
      services: branchServices,
      combos: branchCombos,
      allBranches: locationsRaw.map((l) => ({
        id: l.id,
        name: l.name,
        code: l.code,
        address: l.address,
        phone: l.phone,
        supportedServices: Array.isArray(l.supportedServices) ? l.supportedServices : ['BURIAL'],
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

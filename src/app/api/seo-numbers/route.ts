import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import {
  ADMIN_ROLES,
  MANAGER_AND_ABOVE_ROLES,
  requireAuth,
  resolveScopedLocationId,
} from '@/lib/server/auth';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { createSeoNumberSchema } from '@/lib/server/validators';
import { formatIndianPhone, serializeSeoNumber } from '@/lib/server/voiceAi';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'seo-numbers:get', 120, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const scopedLocId = resolveScopedLocationId(
      user,
      request.nextUrl.searchParams.get('locationId')
    );

    const seoNumbers = await prisma.seoNumber.findMany({
      where: scopedLocId === 'ALL' ? {} : { locationId: scopedLocId },
      include: { location: { select: { name: true, code: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return jsonNoStore({
      seoNumbers: seoNumbers.map(serializeSeoNumber),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'seo-numbers:post', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const input = await parseJsonBody(request, createSeoNumberSchema);

    const location = await prisma.location.findUnique({
      where: { id: input.locationId },
      select: { id: true, name: true, code: true },
    });
    if (!location) {
      throw new HttpError(404, 'Selected branch location not found.', 'LOCATION_NOT_FOUND');
    }

    const created = await prisma.seoNumber.create({
      data: {
        id: `SEO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        label: input.label,
        seoSource: input.seoSource,
        publishedPhone: formatIndianPhone(input.publishedPhone),
        virtualDid: input.virtualDid ? formatIndianPhone(input.virtualDid) : null,
        locationId: location.id,
        siteMapUrl: input.siteMapUrl || null,
        managerEscalationPhone: formatIndianPhone(input.managerEscalationPhone),
        ambulanceDispatchPhone: input.ambulanceDispatchPhone
          ? formatIndianPhone(input.ambulanceDispatchPhone)
          : null,
        voiceMode: input.voiceMode,
        active: input.active,
      },
      include: { location: { select: { name: true, code: true } } },
    });

    return jsonNoStore({ seoNumber: serializeSeoNumber(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

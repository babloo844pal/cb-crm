import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth, resolveScopedLocationId } from '@/lib/server/auth';
import {
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  serializeSubscription,
} from '@/lib/server/security';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'subscriptions:get', 120, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });

    const requestedLoc = request.nextUrl.searchParams.get('locationId');
    const scopedLocId = resolveScopedLocationId(user, requestedLoc);

    const subscriptions = await prisma.namePlateSubscription.findMany({
      where: scopedLocId === 'ALL' ? {} : { locationId: scopedLocId },
      orderBy: { expiryDate: 'asc' },
      take: 500,
    });

    return jsonNoStore({
      subscriptions: subscriptions.map(serializeSubscription),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

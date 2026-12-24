import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  addYearsIsoDate,
  assertSameOrigin,
  enforceRateLimit,
  getTodayIsoDate,
  handleApiError,
  jsonNoStore,
  serializeSubscription,
} from '@/lib/server/security';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'subscriptions:renew', 30, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const { id } = await context.params;

    const updated = await prisma.$transaction(async (tx) => {
      const sub = await tx.namePlateSubscription.findUnique({ where: { id } });
      if (!sub) {
        throw new HttpError(404, 'Subscription not found.', 'NOT_FOUND');
      }

      if (!isAdminRole(user.role) && sub.locationId !== user.assignedLocationId) {
        throw new HttpError(
          403,
          'You cannot renew subscriptions outside your assigned branch.',
          'BRANCH_FORBIDDEN'
        );
      }

      // Look up authoritative annual Name Plate renewal fee from DB
      const namePlateSrv = await tx.serviceItem.findFirst({
        where: { category: 'NAME_PLATE', active: true },
        orderBy: { createdAt: 'asc' },
      });
      const renewalAmount = namePlateSrv?.price ?? 5000;

      const todayStr = getTodayIsoDate();
      // Extend from whichever is later: today or current expiry date
      const baseDate = sub.expiryDate > todayStr ? sub.expiryDate : todayStr;
      const newExpiryDate = addYearsIsoDate(baseDate, 1);

      const updatedSub = await tx.namePlateSubscription.update({
        where: { id: sub.id },
        data: {
          expiryDate: newExpiryDate,
          amountPaid: sub.amountPaid + renewalAmount,
          status: 'RENEWED_TODAY',
          lastRenewedAt: new Date(),
        },
      });

      await tx.subscriptionRenewal.create({
        data: {
          id: `RNW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          subscriptionId: sub.id,
          locationId: sub.locationId,
          amountPaid: renewalAmount,
          previousExpiryDate: sub.expiryDate,
          newExpiryDate,
          renewedByUserId: user.uid,
          renewedByStaff: user.displayName,
        },
      });

      return updatedSub;
    });

    return jsonNoStore({ subscription: serializeSubscription(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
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
    enforceRateLimit(request, 'subscriptions:reminder', 60, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const { id } = await context.params;

    const sub = await prisma.namePlateSubscription.findUnique({ where: { id } });
    if (!sub) {
      throw new HttpError(404, 'Subscription not found.', 'NOT_FOUND');
    }

    if (!isAdminRole(user.role) && sub.locationId !== user.assignedLocationId) {
      throw new HttpError(403, 'Cannot access subscriptions outside your branch.', 'BRANCH_FORBIDDEN');
    }

    const updated = await prisma.namePlateSubscription.update({
      where: { id: sub.id },
      data: { lastReminderSentAt: new Date() },
    });

    return jsonNoStore({ subscription: serializeSubscription(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { ALL_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
} from '@/lib/server/security';
import { serializeBill } from '@/lib/server/billing';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'bills:whatsapp', 60, 60_000);
    const user = await requireAuth(request, { roles: ALL_ROLES });
    const { id } = await context.params;

    const bill = await prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    if (!isAdminRole(user.role) && bill.locationId !== user.assignedLocationId) {
      throw new HttpError(403, 'Cannot access bills outside your assigned branch.', 'BRANCH_FORBIDDEN');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.billDeliveryLog.create({
        data: {
          id: `DLV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          billId: bill.id,
          channel: 'WHATSAPP',
          recipient: bill.whatsappNumber,
          sentByUserId: user.uid,
          sentByStaff: user.displayName,
        },
      });

      return tx.bill.update({
        where: { id: bill.id },
        data: { whatsappSentAt: new Date() },
        include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
      });
    });

    return jsonNoStore({ bill: serializeBill(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

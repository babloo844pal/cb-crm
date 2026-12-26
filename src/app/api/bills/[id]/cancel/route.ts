import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { ADMIN_ROLES, requireAuth } from '@/lib/server/auth';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { cancelBillSchema } from '@/lib/server/validators';
import { serializeBill } from '@/lib/server/billing';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'bills:cancel', 20, 60_000);
    const admin = await requireAuth(request, { roles: ADMIN_ROLES });
    const { id } = await context.params;
    const { reason } = await parseJsonBody(request, cancelBillSchema);

    const existing = await prisma.bill.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    if (existing.status === 'CANCELLED') {
      throw new HttpError(400, 'This bill is already cancelled.', 'ALREADY_CANCELLED');
    }

    const updated = await prisma.bill.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
        cancelledByStaff: admin.displayName,
      },
      include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
    });

    return jsonNoStore({ bill: serializeBill(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

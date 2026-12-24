import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { ALL_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import { HttpError, enforceRateLimit, handleApiError, jsonNoStore } from '@/lib/server/security';
import { serializeBill } from '@/lib/server/billing';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    enforceRateLimit(request, 'bills:get:id', 120, 60_000);
    const user = await requireAuth(request, { roles: ALL_ROLES });
    const { id } = await context.params;

    const bill = await prisma.bill.findUnique({
      where: { id },
      include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
    });

    if (!bill) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    if (!isAdminRole(user.role) && bill.locationId !== user.assignedLocationId) {
      throw new HttpError(403, 'Cannot access bills outside your assigned branch.', 'BRANCH_FORBIDDEN');
    }

    return jsonNoStore({ bill: serializeBill(bill) });
  } catch (err) {
    return handleApiError(err);
  }
}

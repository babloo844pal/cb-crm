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
  parseJsonBody,
} from '@/lib/server/security';
import { updateLeadSchema } from '@/lib/server/validators';
import { buildPickupMapUrl, serializeLead } from '@/lib/server/voiceAi';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'leads:patch', 60, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const { id } = await context.params;

    const existing = await prisma.lead.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Lead record not found.', 'NOT_FOUND');
    }

    if (!isAdminRole(user.role) && existing.locationId !== user.assignedLocationId) {
      throw new HttpError(
        403,
        'You cannot update leads outside your assigned branch.',
        'BRANCH_FORBIDDEN'
      );
    }

    const input = await parseJsonBody(request, updateLeadSchema);

    const nextLat =
      input.pickupLatitude !== undefined ? input.pickupLatitude : existing.pickupLatitude;
    const nextLng =
      input.pickupLongitude !== undefined ? input.pickupLongitude : existing.pickupLongitude;
    const nextMapUrl =
      input.pickupMapUrl !== undefined
        ? input.pickupMapUrl || buildPickupMapUrl(nextLat, nextLng)
        : input.pickupLatitude !== undefined || input.pickupLongitude !== undefined
        ? buildPickupMapUrl(nextLat, nextLng)
        : undefined;

    const updated = await prisma.lead.update({
      where: { id },
      data: {
        ...(input.customerName !== undefined ? { customerName: input.customerName || null } : {}),
        ...(input.petName !== undefined ? { petName: input.petName || null } : {}),
        ...(input.petType !== undefined ? { petType: input.petType } : {}),
        ...(input.serviceInterest !== undefined ? { serviceInterest: input.serviceInterest } : {}),
        ...(input.visitMode !== undefined ? { visitMode: input.visitMode } : {}),
        ...(input.quotedAmount !== undefined ? { quotedAmount: input.quotedAmount } : {}),
        ...(input.pickupAddress !== undefined
          ? { pickupAddress: input.pickupAddress || null }
          : {}),
        ...(input.pickupLatitude !== undefined ? { pickupLatitude: input.pickupLatitude } : {}),
        ...(input.pickupLongitude !== undefined ? { pickupLongitude: input.pickupLongitude } : {}),
        ...(nextMapUrl !== undefined ? { pickupMapUrl: nextMapUrl } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.escalatedToHuman !== undefined
          ? { escalatedToHuman: input.escalatedToHuman }
          : {}),
        ...(input.escalationReason !== undefined
          ? { escalationReason: input.escalationReason || null }
          : {}),
        ...(input.markSitePinSent ? { sitePinSentAt: new Date() } : {}),
        ...(input.markAmbulanceDispatched
          ? {
              ambulanceDispatchedAt: new Date(),
              visitMode: 'AMBULANCE_REQUIRED',
              ...(existing.status !== 'BOOKED' ? { status: 'AMBULANCE_DISPATCHED' } : {}),
            }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      },
      include: {
        callLogs: { orderBy: { startedAt: 'desc' }, take: 10 },
      },
    });

    return jsonNoStore({ lead: serializeLead(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

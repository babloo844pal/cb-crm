import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { ADMIN_ROLES, requireAuth } from '@/lib/server/auth';
import {
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { updateLocationSchema } from '@/lib/server/validators';
import { serializeLocation } from '@/lib/server/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'locations:patch', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const { id } = await context.params;
    const input = await parseJsonBody(request, updateLocationSchema);
    const uniqueServices = Array.from(new Set(input.supportedServices));
    const hasBurial = uniqueServices.includes('BURIAL');
    const tot = hasBurial ? input.totalPlots : 0;
    const occ = hasBurial ? Math.min(input.occupiedPlots, tot) : 0;

    const updated = await prisma.location.update({
      where: { id },
      data: {
        name: input.name,
        code: input.code,
        address: input.address,
        phone: input.phone,
        totalPlots: tot,
        occupiedPlots: occ,
        availablePlots: Math.max(0, tot - occ),
        supportedServices: uniqueServices,
      },
    });

    return jsonNoStore({ location: serializeLocation(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

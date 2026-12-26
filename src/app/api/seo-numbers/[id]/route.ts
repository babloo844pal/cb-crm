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
import { updateSeoNumberSchema } from '@/lib/server/validators';
import { formatIndianPhone, serializeSeoNumber } from '@/lib/server/voiceAi';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'seo-numbers:patch', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });
    const { id } = await context.params;

    const existing = await prisma.seoNumber.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'SEO number record not found.', 'NOT_FOUND');
    }

    const input = await parseJsonBody(request, updateSeoNumberSchema);

    if (input.locationId) {
      const loc = await prisma.location.findUnique({ where: { id: input.locationId } });
      if (!loc) {
        throw new HttpError(404, 'Selected branch location not found.', 'LOCATION_NOT_FOUND');
      }
    }

    const updated = await prisma.seoNumber.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.seoSource !== undefined ? { seoSource: input.seoSource } : {}),
        ...(input.publishedPhone !== undefined
          ? { publishedPhone: formatIndianPhone(input.publishedPhone) }
          : {}),
        ...(input.virtualDid !== undefined
          ? {
              virtualDid: input.virtualDid ? formatIndianPhone(input.virtualDid) : null,
            }
          : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.siteMapUrl !== undefined ? { siteMapUrl: input.siteMapUrl || null } : {}),
        ...(input.managerEscalationPhone !== undefined
          ? { managerEscalationPhone: formatIndianPhone(input.managerEscalationPhone) }
          : {}),
        ...(input.ambulanceDispatchPhone !== undefined
          ? {
              ambulanceDispatchPhone: input.ambulanceDispatchPhone
                ? formatIndianPhone(input.ambulanceDispatchPhone)
                : null,
            }
          : {}),
        ...(input.voiceMode !== undefined ? { voiceMode: input.voiceMode } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      },
      include: { location: { select: { name: true, code: true } } },
    });

    return jsonNoStore({ seoNumber: serializeSeoNumber(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'seo-numbers:delete', 20, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });
    const { id } = await context.params;

    await prisma.seoNumber.delete({ where: { id } });
    return jsonNoStore({ deleted: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}

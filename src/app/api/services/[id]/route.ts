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
import { updateServiceSchema } from '@/lib/server/validators';
import { serializeService } from '@/lib/server/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'services:patch', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const { id } = await context.params;
    const input = await parseJsonBody(request, updateServiceSchema);

    const updated = await prisma.serviceItem.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
        price: input.price,
        category: input.category,
        active: input.active,
        ...(input.isSubscription !== undefined ? { isSubscription: input.isSubscription } : {}),
        ...(input.subscriptionYears !== undefined
          ? { subscriptionYears: input.subscriptionYears }
          : {}),
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
      },
    });

    return jsonNoStore({ service: serializeService(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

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
import { updateComboSchema } from '@/lib/server/validators';
import { serializeCombo } from '@/lib/server/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'combos:patch', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const { id } = await context.params;
    const input = await parseJsonBody(request, updateComboSchema);
    const uniqueSrvIds = Array.from(new Set(input.bundledServiceIds));

    const bundledServices = await prisma.serviceItem.findMany({
      where: { id: { in: uniqueSrvIds } },
    });

    if (bundledServices.length !== uniqueSrvIds.length) {
      throw new HttpError(400, 'One or more bundled service IDs are invalid.', 'INVALID_SERVICES');
    }

    const totalOriginalPrice = bundledServices.reduce((sum, s) => sum + s.price, 0);
    const savings = Math.max(0, totalOriginalPrice - input.comboPrice);
    const includesNamePlate = bundledServices.some(
      (s) => s.category === 'NAME_PLATE' || s.id === 'SRV-102'
    );

    const hasBurial = bundledServices.some((s) => s.category === 'BURIAL');
    const hasCremation = bundledServices.some((s) => s.category === 'CREMATION');
    const inferredCategory =
      input.category ||
      (hasBurial && !hasCremation ? 'BURIAL' : hasCremation && !hasBurial ? 'CREMATION' : 'ALL');

    const updated = await prisma.comboPackage.update({
      where: { id },
      data: {
        packageName: input.packageName,
        description: input.description,
        bundledServiceIds: uniqueSrvIds,
        totalOriginalPrice,
        comboPrice: input.comboPrice,
        savings,
        includesNamePlate,
        category: inferredCategory,
        active: input.active,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
      },
    });

    return jsonNoStore({ combo: serializeCombo(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { ADMIN_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { createComboSchema } from '@/lib/server/validators';
import { serializeCombo } from '@/lib/server/serializers';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'combos:get', 120, 60_000);
    const user = await requireAuth(request);

    const combos = await prisma.comboPackage.findMany({
      where: isAdminRole(user.role) ? {} : { active: true },
      orderBy: { createdAt: 'asc' },
    });

    return jsonNoStore({ combos: combos.map(serializeCombo) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'combos:post', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const input = await parseJsonBody(request, createComboSchema);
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

    const created = await prisma.comboPackage.create({
      data: {
        id: `CMB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        packageName: input.packageName,
        description: input.description,
        bundledServiceIds: uniqueSrvIds,
        totalOriginalPrice,
        comboPrice: input.comboPrice,
        savings,
        includesNamePlate,
        category: inferredCategory,
        active: true,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
      },
    });

    return jsonNoStore({ combo: serializeCombo(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

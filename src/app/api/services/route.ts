import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { ADMIN_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { createServiceSchema } from '@/lib/server/validators';
import { serializeService } from '@/lib/server/serializers';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'services:get', 120, 60_000);
    const user = await requireAuth(request);

    const services = await prisma.serviceItem.findMany({
      where: isAdminRole(user.role) ? {} : { active: true },
      orderBy: { createdAt: 'asc' },
    });

    return jsonNoStore({ services: services.map(serializeService) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'services:post', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const input = await parseJsonBody(request, createServiceSchema);

    const created = await prisma.serviceItem.create({
      data: {
        id: `SRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        name: input.name,
        description: input.description,
        price: input.price,
        category: input.category,
        isSubscription: input.isSubscription ?? false,
        subscriptionYears: input.subscriptionYears ?? (input.isSubscription ? 1 : null),
        active: true,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
      },
    });

    return jsonNoStore({ service: serializeService(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

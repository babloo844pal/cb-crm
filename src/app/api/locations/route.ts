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
import { createLocationSchema } from '@/lib/server/validators';
import { serializeLocation } from '@/lib/server/serializers';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'locations:get', 120, 60_000);
    const user = await requireAuth(request);

    const locations = await prisma.location.findMany({
      where: isAdminRole(user.role) ? {} : { id: user.assignedLocationId! },
      orderBy: { createdAt: 'asc' },
    });

    return jsonNoStore({ locations: locations.map(serializeLocation) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'locations:post', 30, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const input = await parseJsonBody(request, createLocationSchema);
    const uniqueServices = Array.from(new Set(input.supportedServices));
    const hasBurial = uniqueServices.includes('BURIAL');
    const finalPlots = hasBurial ? input.totalPlots : 0;

    const created = await prisma.location.create({
      data: {
        id: `LOC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        name: input.name,
        code: input.code,
        address: input.address,
        phone: input.phone,
        totalPlots: finalPlots,
        occupiedPlots: 0,
        availablePlots: finalPlots,
        supportedServices: uniqueServices,
      },
    });

    return jsonNoStore({ location: serializeLocation(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

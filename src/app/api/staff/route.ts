import { NextRequest } from 'next/server';
import crypto from 'crypto';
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
import { inviteStaffSchema } from '@/lib/server/validators';
import { serializeUser } from '@/lib/server/serializers';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'staff:get', 120, 60_000);
    await requireAuth(request, { roles: ADMIN_ROLES });

    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return jsonNoStore({ users: users.map(serializeUser) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'staff:post', 30, 60_000);
    const admin = await requireAuth(request, { roles: ADMIN_ROLES });

    const input = await parseJsonBody(request, inviteStaffSchema);

    let resolvedLocationId: string | null = null;
    if (input.role !== 'ADMIN') {
      const loc = await prisma.location.findUnique({
        where: { id: input.assignedLocationId! },
      });
      if (!loc) {
        throw new HttpError(400, 'Assigned branch location does not exist.', 'INVALID_LOCATION');
      }
      resolvedLocationId = loc.id;
    }

    const created = await prisma.user.create({
      data: {
        uid: `USR-${input.role.slice(0, 3)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        email: input.email,
        displayName: input.displayName || input.email.split('@')[0],
        role: input.role,
        assignedLocationId: resolvedLocationId,
        invitedBy: admin.email,
        status: 'INVITED',
      },
    });

    return jsonNoStore({ user: serializeUser(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

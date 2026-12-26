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
import { updateStaffSchema } from '@/lib/server/validators';
import { serializeUser } from '@/lib/server/serializers';
import { getFirebaseAdminAuth, isFirebaseAdminConfigured } from '@/lib/server/firebaseAdmin';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'staff:patch', 30, 60_000);
    const admin = await requireAuth(request, { roles: ADMIN_ROLES });

    const { uid } = await context.params;
    const input = await parseJsonBody(request, updateStaffSchema);

    const target = await prisma.user.findUnique({ where: { uid } });
    if (!target) {
      throw new HttpError(404, 'Staff member not found.', 'NOT_FOUND');
    }

    // Super Admin is immutable and cannot be edited/demoted via API
    if (target.role === 'SUPER_ADMIN') {
      throw new HttpError(
        403,
        'Super Administrator accounts are protected and cannot be modified.',
        'SUPER_ADMIN_PROTECTED'
      );
    }

    if (uid === admin.uid && input.role !== target.role) {
      throw new HttpError(
        400,
        'You cannot change your own role. Ask another administrator.',
        'CANNOT_CHANGE_OWN_ROLE'
      );
    }

    // Prevent demoting the last active administrator
    if (target.role === 'ADMIN' && input.role !== 'ADMIN') {
      const activeAdmins = await prisma.user.count({
        where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] }, status: 'ACTIVE' },
      });
      if (activeAdmins <= 1) {
        throw new HttpError(
          400,
          'Cannot demote the last active administrator account.',
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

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

    const updated = await prisma.user.update({
      where: { uid },
      data: {
        role: input.role,
        assignedLocationId: resolvedLocationId,
        ...(input.displayName ? { displayName: input.displayName } : {}),
      },
    });

    return jsonNoStore({ user: serializeUser(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'staff:delete', 30, 60_000);
    const admin = await requireAuth(request, { roles: ADMIN_ROLES });

    const { uid } = await context.params;

    if (uid === admin.uid) {
      throw new HttpError(
        400,
        'You cannot remove your own administrator account.',
        'CANNOT_DELETE_SELF'
      );
    }

    const target = await prisma.user.findUnique({ where: { uid } });
    if (!target) {
      throw new HttpError(404, 'Staff member not found.', 'NOT_FOUND');
    }

    // Super Admin is immutable and protected from removal by any role
    if (target.role === 'SUPER_ADMIN') {
      throw new HttpError(
        403,
        'Super Administrator accounts are protected and cannot be removed.',
        'SUPER_ADMIN_PROTECTED'
      );
    }

    if (target.role === 'ADMIN') {
      const activeAdmins = await prisma.user.count({
        where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] }, status: 'ACTIVE' },
      });
      if (activeAdmins <= 1) {
        throw new HttpError(
          400,
          'Cannot delete the last active administrator account.',
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    await prisma.user.delete({ where: { uid } });

    // Revoke active Firebase sessions immediately if user had signed in
    if (target.firebaseUid && isFirebaseAdminConfigured()) {
      try {
        await getFirebaseAdminAuth().revokeRefreshTokens(target.firebaseUid);
      } catch {
        // Non-fatal if Firebase account no longer exists
      }
    }

    return jsonNoStore({ deleted: true, uid });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireAuth } from '@/lib/server/auth';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
} from '@/lib/server/security';
import { getFirebaseAdminAuth, isFirebaseAdminConfigured } from '@/lib/server/firebaseAdmin';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'staff:delete', 30, 60_000);
    const admin = await requireAuth(request, { roles: ['ADMIN'] });

    const { uid } = await context.params;

    if (uid === admin.uid) {
      throw new HttpError(400, 'You cannot remove your own administrator account.', 'CANNOT_DELETE_SELF');
    }

    const target = await prisma.user.findUnique({ where: { uid } });
    if (!target) {
      throw new HttpError(404, 'Staff member not found.', 'NOT_FOUND');
    }

    if (target.role === 'ADMIN') {
      const activeAdmins = await prisma.user.count({
        where: { role: 'ADMIN', status: 'ACTIVE' },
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

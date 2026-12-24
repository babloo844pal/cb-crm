import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { getFirebaseAdminAuth, isFirebaseAdminConfigured } from '@/lib/server/firebaseAdmin';
import {
  SESSION_COOKIE_NAME,
  getAuthenticatedUser,
  getSessionCookieOptions,
  getSessionMaxAgeMs,
} from '@/lib/server/auth';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { sessionLoginSchema } from '@/lib/server/validators';
import { serializeUser } from '@/lib/server/serializers';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'auth:session:get', 60, 60_000);
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return jsonNoStore({ authenticated: false, user: null }, 200);
    }

    return jsonNoStore({
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        role: user.role,
        assignedLocationId: user.assignedLocationId,
        invitedBy: user.invitedBy,
        status: user.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'auth:session:post', 15, 60_000);

    if (!isFirebaseAdminConfigured()) {
      throw new HttpError(
        503,
        'Authentication server is not configured. Set Firebase Admin SDK credentials.',
        'AUTH_NOT_CONFIGURED'
      );
    }

    const { idToken } = await parseJsonBody(request, sessionLoginSchema, 16_384);
    const adminAuth = getFirebaseAdminAuth();

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken, true);
    } catch {
      throw new HttpError(401, 'Invalid or expired Google sign-in token.', 'INVALID_ID_TOKEN');
    }

    // Require fresh auth_time (within 5 minutes) to prevent replay of stale ID tokens
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!decoded.auth_time || nowSeconds - decoded.auth_time > 5 * 60) {
      throw new HttpError(
        401,
        'Recent Google sign-in is required. Please sign in again.',
        'STALE_ID_TOKEN'
      );
    }

    if (!decoded.email || decoded.email_verified !== true) {
      throw new HttpError(
        403,
        'A verified Google email address is required to access Peaceful Paws CRM.',
        'UNVERIFIED_EMAIL'
      );
    }

    const emailLower = decoded.email.trim().toLowerCase();
    const bootstrapAdminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'krydacloud@gmail.com')
      .trim()
      .toLowerCase();
    const isBootstrapSuperAdmin = Boolean(bootstrapAdminEmail && emailLower === bootstrapAdminEmail);

    let dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ firebaseUid: decoded.uid }, { email: emailLower }],
      },
    });

    // Allow first-time auto-provisioning ONLY for explicitly configured BOOTSTRAP_ADMIN_EMAIL (as SUPER_ADMIN)
    if (!dbUser && isBootstrapSuperAdmin) {
      dbUser = await prisma.user.create({
        data: {
          uid: `USR-SUPERADMIN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          firebaseUid: decoded.uid,
          email: emailLower,
          displayName: decoded.name || emailLower.split('@')[0],
          photoURL: decoded.picture || null,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
        },
      });
    }

    if (!dbUser) {
      throw new HttpError(
        403,
        'Your Google account is not registered for this CRM. Ask an administrator to invite your email.',
        'USER_NOT_AUTHORIZED'
      );
    }

    if (dbUser.status === 'DISABLED') {
      throw new HttpError(
        403,
        'Your account has been disabled. Please contact an administrator.',
        'USER_DISABLED'
      );
    }

    // Activate INVITED user on first verified Google login, ensure bootstrap email is SUPER_ADMIN, & sync Firebase UID/profile
    dbUser = await prisma.user.update({
      where: { uid: dbUser.uid },
      data: {
        firebaseUid: decoded.uid,
        status: 'ACTIVE',
        ...(isBootstrapSuperAdmin ? { role: 'SUPER_ADMIN', assignedLocationId: null } : {}),
        photoURL: decoded.picture ?? dbUser.photoURL,
        displayName:
          dbUser.displayName && dbUser.displayName !== emailLower.split('@')[0]
            ? dbUser.displayName
            : decoded.name || dbUser.displayName,
      },
    });

    const maxAgeMs = getSessionMaxAgeMs();
    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: maxAgeMs,
    });

    const response = jsonNoStore({
      authenticated: true,
      user: serializeUser(dbUser),
    });

    response.cookies.set({
      ...getSessionCookieOptions(Math.floor(maxAgeMs / 1000)),
      value: sessionCookie,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'auth:session:delete', 30, 60_000);

    const existingCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (existingCookie && isFirebaseAdminConfigured()) {
      try {
        const adminAuth = getFirebaseAdminAuth();
        const decoded = await adminAuth.verifySessionCookie(existingCookie, false);
        await adminAuth.revokeRefreshTokens(decoded.sub);
      } catch {
        // Ignore invalid/expired cookie on logout
      }
    }

    const response = jsonNoStore({ authenticated: false, user: null });
    response.cookies.set({
      ...getSessionCookieOptions(0),
      value: '',
      maxAge: 0,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

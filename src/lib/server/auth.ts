import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { prisma } from './prisma';
import { getFirebaseAdminAuth } from './firebaseAdmin';
import { HttpError } from './security';
import { isAdminRole, type AppUser, type UserRole } from '../types';

export const ADMIN_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN'];
export const MANAGER_AND_ABOVE_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];
export const ALL_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OPERATOR'];

export const SESSION_COOKIE_NAME = '__session';

const DEFAULT_SESSION_DAYS = 5;

export function getSessionMaxAgeMs(): number {
  const days = Number(process.env.SESSION_COOKIE_DAYS || DEFAULT_SESSION_DAYS);
  const clampedDays = Number.isFinite(days) ? Math.min(Math.max(days, 1), 14) : DEFAULT_SESSION_DAYS;
  return clampedDays * 24 * 60 * 60 * 1000;
}

export function getSessionCookieOptions(maxAgeSeconds: number) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export interface SessionUser extends AppUser {
  firebaseUid: string;
}

function toSessionUser(
  user: {
    uid: string;
    firebaseUid: string | null;
    email: string;
    displayName: string;
    photoURL: string | null;
    role: UserRole;
    assignedLocationId: string | null;
    invitedBy: string | null;
    status: 'ACTIVE' | 'INVITED' | 'DISABLED';
  },
  fallbackFirebaseUid: string
): SessionUser {
  return {
    uid: user.uid,
    firebaseUid: user.firebaseUid ?? fallbackFirebaseUid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL ?? undefined,
    role: user.role,
    assignedLocationId: user.assignedLocationId ?? undefined,
    invitedBy: user.invitedBy ?? undefined,
    status: user.status === 'INVITED' ? 'INVITED' : 'ACTIVE',
  };
}

export async function getAuthenticatedUser(request?: NextRequest): Promise<SessionUser | null> {
  let sessionCookie: string | undefined;

  if (request) {
    sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const cookieStore = await cookies();
    sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!sessionCookie) {
    return null;
  }

  try {
    const auth = getFirebaseAdminAuth();
    // checkRevoked: true ensures revoked/disabled Firebase users cannot reuse cookies
    const decoded = await auth.verifySessionCookie(sessionCookie, true);

    if (!decoded.email || decoded.email_verified !== true) {
      return null;
    }

    const emailLower = decoded.email.toLowerCase();

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ firebaseUid: decoded.uid }, { email: emailLower }],
      },
    });

    if (!dbUser || dbUser.status !== 'ACTIVE') {
      return null;
    }

    // Bind firebaseUid on first verified lookup if not set
    if (!dbUser.firebaseUid) {
      await prisma.user.update({
        where: { uid: dbUser.uid },
        data: { firebaseUid: decoded.uid },
      });
    }

    return toSessionUser(dbUser, decoded.uid);
  } catch {
    return null;
  }
}

export async function requireAuth(
  request: NextRequest,
  options?: { roles?: UserRole[] }
): Promise<SessionUser> {
  const user = await getAuthenticatedUser(request);

  if (!user) {
    throw new HttpError(401, 'Authentication required. Please sign in with Google.', 'UNAUTHORIZED');
  }

  if (options?.roles && !options.roles.includes(user.role)) {
    throw new HttpError(
      403,
      'You do not have permission to perform this action.',
      'FORBIDDEN'
    );
  }

  // Non-admins (Manager / Operator) MUST have an assigned branch location
  if (!isAdminRole(user.role) && !user.assignedLocationId) {
    throw new HttpError(
      403,
      'Your account is not assigned to a cemetery branch. Contact an administrator.',
      'NO_BRANCH_ASSIGNED'
    );
  }

  return user;
}

/**
 * Enforces strict multi-branch isolation on the server.
 * - SUPER_ADMIN / ADMIN: can view 'ALL' or any valid branch ID.
 * - MANAGER / OPERATOR: ALWAYS forced to their assignedLocationId regardless of request input.
 */
export function resolveScopedLocationId(
  user: SessionUser,
  requestedLocationId?: string | null
): string | 'ALL' {
  if (!isAdminRole(user.role)) {
    if (!user.assignedLocationId) {
      throw new HttpError(403, 'Account has no assigned branch.', 'NO_BRANCH_ASSIGNED');
    }
    return user.assignedLocationId;
  }

  if (!requestedLocationId || requestedLocationId === 'ALL') {
    return 'ALL';
  }

  return requestedLocationId;
}

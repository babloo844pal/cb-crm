import { NextResponse, type NextRequest } from 'next/server';

/**
 * Next.js 16 Proxy — Defense-in-depth layer for all /api/* requests:
 * 1. Enforces Same-Origin CSRF protection on state-changing requests.
 * 2. Prevents sensitive API responses from being cached by browsers/CDNs.
 * Note: Full cryptographic session verification & RBAC run inside each Route Handler.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/api/')) {
    const method = request.method.toUpperCase();

    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
      const origin = request.headers.get('origin');
      const secFetchSite = request.headers.get('sec-fetch-site');

      if (origin && host) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          if (originHost !== host) {
            return NextResponse.json(
              { error: 'Cross-origin request blocked.', code: 'CSRF_ORIGIN_MISMATCH' },
              { status: 403 }
            );
          }
        } catch {
          return NextResponse.json(
            { error: 'Invalid Origin header.', code: 'CSRF_INVALID_ORIGIN' },
            { status: 403 }
          );
        }
      } else if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
        return NextResponse.json(
          { error: 'Cross-site request blocked.', code: 'CSRF_SEC_FETCH_BLOCKED' },
          { status: 403 }
        );
      }
    }

    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};

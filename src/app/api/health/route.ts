import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { isFirebaseAdminConfigured } from '@/lib/server/firebaseAdmin';
import { enforceRateLimit, handleApiError, jsonNoStore } from '@/lib/server/security';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'health', 60, 60_000);

    let dbHealthy = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }

    const firebaseConfigured = isFirebaseAdminConfigured();

    return jsonNoStore(
      {
        status: dbHealthy ? 'ok' : 'degraded',
        database: dbHealthy ? 'connected' : 'unavailable',
        firebaseAdminConfigured: firebaseConfigured,
        timestamp: new Date().toISOString(),
      },
      dbHealthy ? 200 : 503
    );
  } catch (err) {
    return handleApiError(err);
  }
}

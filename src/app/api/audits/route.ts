import { NextRequest } from 'next/server';
import { jsonNoStore } from '@/lib/server/security';

// [DISABLED FOR NOW: Supervisor Field Audit functionality is temporarily commented out for future use]
export async function GET(_request: NextRequest) {
  void _request;
  return jsonNoStore(
    {
      error: 'Field Audit module is temporarily disabled.',
      code: 'FEATURE_DISABLED',
      auditLogs: [],
    },
    503
  );
}

export async function POST(_request: NextRequest) {
  void _request;
  return jsonNoStore(
    {
      error: 'Field Audit module is temporarily disabled.',
      code: 'FEATURE_DISABLED',
    },
    503
  );
}

/*
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { requireAuth, resolveScopedLocationId } from '@/lib/server/auth';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  parseJsonBody,
  serializeSubscription,
} from '@/lib/server/security';
import { createAuditSchema } from '@/lib/server/validators';
import { serializeAuditLog } from '@/lib/server/serializers';
import type { SubscriptionStatus } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'audits:get', 120, 60_000);
    const user = await requireAuth(request, { roles: ['ADMIN', 'MANAGER'] });

    const requestedLoc = request.nextUrl.searchParams.get('locationId');
    const scopedLocId = resolveScopedLocationId(user, requestedLoc);

    const logs = await prisma.auditLog.findMany({
      where: scopedLocId === 'ALL' ? {} : { locationId: scopedLocId },
      orderBy: { scannedAt: 'desc' },
      take: 200,
    });

    return jsonNoStore({ auditLogs: logs.map(serializeAuditLog) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'audits:post', 60, 60_000);
    const user = await requireAuth(request, { roles: ['ADMIN', 'MANAGER'] });

    const input = await parseJsonBody(request, createAuditSchema);
    const normalizedSerial = input.tagSerial.trim();

    const matchedSub = await prisma.namePlateSubscription.findFirst({
      where: {
        tagSerial: normalizedSerial,
        ...(user.role === 'ADMIN' ? {} : { locationId: user.assignedLocationId! }),
      },
    });

    let resolvedLocationId = matchedSub?.locationId || user.assignedLocationId || input.locationId;
    if (!resolvedLocationId) {
      const firstLoc = await prisma.location.findFirst({ orderBy: { createdAt: 'asc' } });
      if (!firstLoc) {
        throw new HttpError(400, 'No branch location available for audit logging.', 'NO_LOCATION');
      }
      resolvedLocationId = firstLoc.id;
    }

    let statusResult: SubscriptionStatus = 'UNAUTHORIZED';
    let notes =
      'UNAUTHORIZED / UNPAID: Tag serial is NOT registered in the cleared payment ledger for this branch. Flagged as unauthorized installation.';
    let serializedSub = undefined;

    if (matchedSub) {
      serializedSub = serializeSubscription(matchedSub);
      if (serializedSub.daysUntilExpiry < 0) {
        statusResult = 'EXPIRED';
        notes = `EXPIRED: Subscription expired on ${serializedSub.expiryDate}. Immediate renewal required.`;
      } else if (serializedSub.daysUntilExpiry <= 7) {
        statusResult = 'EXPIRING_SOON';
        notes = `EXPIRING / RENEWAL DUE: Subscription expires on ${serializedSub.expiryDate} (${serializedSub.daysUntilExpiry}d left). Owner reminder required.`;
      } else {
        statusResult = serializedSub.status;
        notes = `VALID & PAID: Annual subscription verified until ${serializedSub.expiryDate}. Registered to ${serializedSub.customerName}.`;
      }
    }

    const createdLog = await prisma.auditLog.create({
      data: {
        id: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        locationId: resolvedLocationId,
        subscriptionId: matchedSub?.id ?? null,
        tagSerial: normalizedSerial,
        plotSector: matchedSub ? matchedSub.plotSector : input.plotSector,
        plotNumber: matchedSub ? matchedSub.plotNumber : input.plotNumber,
        scannedByUserId: user.uid,
        scannedBy: user.displayName,
        statusResult,
        petName: matchedSub ? matchedSub.petName : 'Unregistered / Unknown',
        actionTaken: notes,
        flaggedForRemoval: statusResult === 'UNAUTHORIZED',
      },
    });

    return jsonNoStore(
      {
        auditLog: serializeAuditLog(createdLog),
        verification: {
          tagSerial: normalizedSerial,
          subscription: serializedSub,
          statusResult,
          notes,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
*/

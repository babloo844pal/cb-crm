import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import {
  MANAGER_AND_ABOVE_ROLES,
  requireAuth,
  resolveScopedLocationId,
} from '@/lib/server/auth';
import { isAdminRole, type LeadStatus } from '@/lib/types';
import {
  HttpError,
  assertSameOrigin,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { createLeadSchema } from '@/lib/server/validators';
import {
  buildPickupMapUrl,
  formatIndianPhone,
  serializeLead,
} from '@/lib/server/voiceAi';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'leads:get', 120, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });

    const scopedLocId = resolveScopedLocationId(
      user,
      request.nextUrl.searchParams.get('locationId')
    );
    const statusFilter = request.nextUrl.searchParams.get('status');
    const seoNumberId = request.nextUrl.searchParams.get('seoNumberId');

    const leads = await prisma.lead.findMany({
      where: {
        ...(scopedLocId === 'ALL' ? {} : { locationId: scopedLocId }),
        ...(statusFilter && statusFilter !== 'ALL'
          ? { status: statusFilter as LeadStatus }
          : {}),
        ...(seoNumberId && seoNumberId !== 'ALL' ? { seoNumberId } : {}),
      },
      include: {
        callLogs: {
          orderBy: { startedAt: 'desc' },
          take: 10,
        },
      },
      orderBy: { lastCallAt: 'desc' },
      take: 300,
    });

    return jsonNoStore({
      leads: leads.map(serializeLead),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'leads:post', 40, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const input = await parseJsonBody(request, createLeadSchema);

    let seoNumber = null;
    if (input.seoNumberId) {
      seoNumber = await prisma.seoNumber.findUnique({
        where: { id: input.seoNumberId },
      });
      if (!seoNumber) {
        throw new HttpError(404, 'Selected SEO number not found.', 'SEO_NUMBER_NOT_FOUND');
      }
    }

    const requestedLocId = seoNumber?.locationId || input.locationId;
    const targetLocationId = isAdminRole(user.role)
      ? requestedLocId || user.assignedLocationId
      : user.assignedLocationId!;

    if (!targetLocationId) {
      throw new HttpError(400, 'Branch location is required.', 'LOCATION_REQUIRED');
    }

    if (!isAdminRole(user.role) && seoNumber && seoNumber.locationId !== targetLocationId) {
      throw new HttpError(
        403,
        'You cannot create leads for SEO numbers outside your assigned branch.',
        'BRANCH_FORBIDDEN'
      );
    }

    const location = await prisma.location.findUnique({
      where: { id: targetLocationId },
    });
    if (!location) {
      throw new HttpError(404, 'Branch location not found.', 'LOCATION_NOT_FOUND');
    }

    const formattedCaller = formatIndianPhone(input.callerPhone);
    const formattedWhatsapp = input.whatsappNumber
      ? formatIndianPhone(input.whatsappNumber)
      : formattedCaller;
    const computedMapUrl =
      input.pickupMapUrl || buildPickupMapUrl(input.pickupLatitude, input.pickupLongitude);

    const derivedStatus: LeadStatus = input.escalatedToHuman
      ? 'ESCALATED'
      : input.visitMode === 'AMBULANCE_REQUIRED' && computedMapUrl
      ? 'AMBULANCE_DISPATCHED'
      : input.outcome === 'AI_COMPLETED'
      ? 'AI_HANDLED'
      : 'NEW';

    const leadId = `LEAD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const callId = `CALL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const created = await prisma.lead.create({
      data: {
        id: leadId,
        locationId: location.id,
        locationName: location.name,
        seoNumberId: seoNumber?.id ?? null,
        seoSourceLabel: seoNumber?.label || `${location.code} Direct / Manual`,
        dialedNumber: seoNumber?.publishedPhone ?? location.phone,
        callerPhone: formattedCaller,
        whatsappNumber: formattedWhatsapp,
        customerName: input.customerName || null,
        petName: input.petName || null,
        petType: input.petType ?? null,
        serviceInterest: input.serviceInterest ?? null,
        visitMode: input.visitMode,
        languageDetected: input.languageDetected,
        quotedAmount: input.quotedAmount ?? null,
        pickupAddress: input.pickupAddress || null,
        pickupLatitude: input.pickupLatitude ?? null,
        pickupLongitude: input.pickupLongitude ?? null,
        pickupMapUrl: computedMapUrl,
        ambulanceDispatchedAt:
          derivedStatus === 'AMBULANCE_DISPATCHED' ? new Date() : null,
        sentiment: input.sentiment,
        escalatedToHuman: input.escalatedToHuman,
        escalationReason: input.escalationReason || null,
        status: derivedStatus,
        aiSummary: input.aiSummary || null,
        notes: input.notes || null,
        callLogs: {
          create: {
            id: callId,
            locationId: location.id,
            seoNumberId: seoNumber?.id ?? null,
            callerPhone: formattedCaller,
            dialedNumber: seoNumber?.publishedPhone ?? location.phone,
            durationSeconds: input.durationSeconds,
            languageDetected: input.languageDetected,
            outcome: input.outcome,
            sentiment: input.sentiment,
            escalatedToHuman: input.escalatedToHuman,
            escalationReason: input.escalationReason || null,
            recordingUrl: input.recordingUrl || null,
            aiSummary: input.aiSummary || null,
            transcript: input.transcript || null,
            endedAt: new Date(),
          },
        },
      },
      include: {
        callLogs: { orderBy: { startedAt: 'desc' } },
      },
    });

    return jsonNoStore({ lead: serializeLead(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { getAuthenticatedUser, MANAGER_AND_ABOVE_ROLES } from '@/lib/server/auth';
import { isAdminRole, type CallOutcome, type LeadStatus } from '@/lib/types';
import {
  HttpError,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/server/security';
import { voiceWebhookEventSchema } from '@/lib/server/validators';
import {
  buildEscalationBrief,
  buildPickupMapUrl,
  formatIndianPhone,
  getPhoneLast10,
  hasValidVoiceApiSecret,
  serializeLead,
} from '@/lib/server/voiceAi';

/**
 * Inbound Webhook for Cloud Telephony (Exotel / Plivo / Vobiz), Voice AI (Bolna / Sarvam),
 * and WhatsApp Business API events.
 * Authenticated via `x-voice-api-key` (or `Authorization: Bearer <VOICE_API_SECRET>`)
 * OR an authenticated Admin/Manager session (for the in-CRM Call Simulator).
 */
export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'voice:webhook', 180, 60_000);

    const apiKeyValid = hasValidVoiceApiSecret(request);
    let sessionUser = null;
    if (!apiKeyValid) {
      sessionUser = await getAuthenticatedUser(request);
      if (!sessionUser || !MANAGER_AND_ABOVE_ROLES.includes(sessionUser.role)) {
        throw new HttpError(
          401,
          'Valid Voice API key (x-voice-api-key) or authenticated Manager/Admin session required.',
          'VOICE_UNAUTHORIZED'
        );
      }
    }

    const input = await parseJsonBody(request, voiceWebhookEventSchema);

    const [seoNumbers, allLocations] = await Promise.all([
      prisma.seoNumber.findMany({
        include: { location: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.location.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);

    if (allLocations.length === 0) {
      throw new HttpError(400, 'No branch locations configured in CRM.', 'NO_LOCATIONS');
    }

    // Match dialed SEO number (supports published SIM or cloud virtual DID)
    const dialedLast10 = getPhoneLast10(input.dialedNumber);
    const matchedSeo = dialedLast10
      ? seoNumbers.find(
          (s) =>
            getPhoneLast10(s.publishedPhone) === dialedLast10 ||
            (s.virtualDid && getPhoneLast10(s.virtualDid) === dialedLast10)
        )
      : undefined;

    let targetLocation =
      matchedSeo?.location ||
      (input.locationId ? allLocations.find((l) => l.id === input.locationId) : undefined) ||
      allLocations[0];

    // If invoked via Manager browser simulator, enforce manager branch scope
    if (sessionUser && !isAdminRole(sessionUser.role) && sessionUser.assignedLocationId) {
      const assignedLoc = allLocations.find((l) => l.id === sessionUser.assignedLocationId);
      if (assignedLoc) {
        targetLocation = assignedLoc;
      }
    }

    const formattedCaller = formatIndianPhone(input.callerPhone);
    const callerLast10 = getPhoneLast10(formattedCaller);
    const computedMapUrl =
      input.pickupMapUrl || buildPickupMapUrl(input.pickupLatitude, input.pickupLongitude);

    const recentWindowStart = new Date(Date.now() - 48 * 60 * 60 * 1000);

    // Find an existing open lead for this caller at this branch within the last 48 hours
    const candidateLeads = await prisma.lead.findMany({
      where: {
        locationId: targetLocation.id,
        status: { notIn: ['BOOKED', 'LOST'] },
        createdAt: { gte: recentWindowStart },
      },
      orderBy: { lastCallAt: 'desc' },
      take: 50,
    });

    const existingLead = candidateLeads.find(
      (l) => getPhoneLast10(l.callerPhone) === callerLast10
    );

    const isEscalationEvent =
      input.eventType === 'HUMAN_ESCALATED' || input.escalatedToHuman === true;
    const isAmbulanceEvent =
      input.eventType === 'AMBULANCE_PIN_RECEIVED' ||
      input.visitMode === 'AMBULANCE_REQUIRED';

    let nextStatus: LeadStatus = existingLead?.status || 'NEW';
    if (isEscalationEvent) {
      nextStatus = 'ESCALATED';
    } else if (input.eventType === 'AMBULANCE_PIN_RECEIVED') {
      nextStatus = 'AMBULANCE_DISPATCHED';
    } else if (input.eventType === 'CALL_COMPLETED') {
      if (input.outcome === 'ABANDONED') {
        nextStatus = existingLead?.status === 'ESCALATED' ? 'ESCALATED' : 'FOLLOW_UP';
      } else if (nextStatus === 'NEW') {
        nextStatus = 'AI_HANDLED';
      }
    }

    const derivedOutcome: CallOutcome =
      input.outcome ||
      (isEscalationEvent
        ? 'TRANSFERRED_HUMAN'
        : input.eventType === 'CALL_COMPLETED'
        ? 'AI_COMPLETED'
        : 'AI_COMPLETED');

    const resultLead = await prisma.$transaction(async (tx) => {
      let leadId = existingLead?.id;

      if (existingLead) {
        await tx.lead.update({
          where: { id: existingLead.id },
          data: {
            ...(input.customerName ? { customerName: input.customerName } : {}),
            ...(input.petName ? { petName: input.petName } : {}),
            ...(input.petType ? { petType: input.petType } : {}),
            ...(input.serviceInterest ? { serviceInterest: input.serviceInterest } : {}),
            ...(isAmbulanceEvent
              ? { visitMode: 'AMBULANCE_REQUIRED' }
              : input.visitMode
              ? { visitMode: input.visitMode }
              : {}),
            ...(input.languageDetected ? { languageDetected: input.languageDetected } : {}),
            ...(input.quotedAmount !== undefined ? { quotedAmount: input.quotedAmount } : {}),
            ...(input.pickupAddress ? { pickupAddress: input.pickupAddress } : {}),
            ...(input.pickupLatitude !== undefined
              ? { pickupLatitude: input.pickupLatitude }
              : {}),
            ...(input.pickupLongitude !== undefined
              ? { pickupLongitude: input.pickupLongitude }
              : {}),
            ...(computedMapUrl ? { pickupMapUrl: computedMapUrl } : {}),
            ...(input.eventType === 'AMBULANCE_PIN_RECEIVED'
              ? { ambulanceDispatchedAt: new Date() }
              : {}),
            ...(input.eventType === 'WHATSAPP_SENT' ? { sitePinSentAt: new Date() } : {}),
            ...(input.sentiment ? { sentiment: input.sentiment } : {}),
            ...(isEscalationEvent ? { escalatedToHuman: true } : {}),
            ...(input.escalationReason ? { escalationReason: input.escalationReason } : {}),
            ...(input.aiSummary ? { aiSummary: input.aiSummary } : {}),
            status: nextStatus,
            lastCallAt: new Date(),
          },
        });
      } else {
        leadId = `LEAD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        await tx.lead.create({
          data: {
            id: leadId,
            locationId: targetLocation.id,
            locationName: targetLocation.name,
            seoNumberId: matchedSeo?.id ?? null,
            seoSourceLabel: matchedSeo?.label || `${targetLocation.code} Inbound`,
            dialedNumber:
              matchedSeo?.publishedPhone || input.dialedNumber || targetLocation.phone,
            callerPhone: formattedCaller,
            whatsappNumber: formattedCaller,
            customerName: input.customerName || null,
            petName: input.petName || null,
            petType: input.petType ?? null,
            serviceInterest: input.serviceInterest ?? null,
            visitMode: isAmbulanceEvent
              ? 'AMBULANCE_REQUIRED'
              : input.visitMode || 'INQUIRY_ONLY',
            languageDetected: input.languageDetected || 'Hinglish',
            quotedAmount: input.quotedAmount ?? null,
            pickupAddress: input.pickupAddress || null,
            pickupLatitude: input.pickupLatitude ?? null,
            pickupLongitude: input.pickupLongitude ?? null,
            pickupMapUrl: computedMapUrl,
            ambulanceDispatchedAt:
              input.eventType === 'AMBULANCE_PIN_RECEIVED' ? new Date() : null,
            sitePinSentAt: input.eventType === 'WHATSAPP_SENT' ? new Date() : null,
            sentiment: input.sentiment || 'CALM',
            escalatedToHuman: isEscalationEvent,
            escalationReason: input.escalationReason || null,
            status: nextStatus,
            aiSummary: input.aiSummary || null,
          },
        });
      }

      // Record or update CallLog for call lifecycle events
      if (
        leadId &&
        (input.eventType === 'CALL_STARTED' ||
          input.eventType === 'CALL_COMPLETED' ||
          input.eventType === 'HUMAN_ESCALATED')
      ) {
        if (input.externalCallId) {
          await tx.callLog.upsert({
            where: { externalCallId: input.externalCallId },
            create: {
              id: `CALL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
              externalCallId: input.externalCallId,
              leadId,
              locationId: targetLocation.id,
              seoNumberId: matchedSeo?.id ?? null,
              callerPhone: formattedCaller,
              dialedNumber:
                matchedSeo?.publishedPhone || input.dialedNumber || targetLocation.phone,
              durationSeconds: input.durationSeconds ?? 0,
              languageDetected: input.languageDetected || 'Hinglish',
              outcome: derivedOutcome,
              sentiment: input.sentiment || 'CALM',
              escalatedToHuman: isEscalationEvent,
              escalationReason: input.escalationReason || null,
              recordingUrl: input.recordingUrl || null,
              aiSummary: input.aiSummary || null,
              transcript: input.transcript || null,
              endedAt: input.eventType === 'CALL_STARTED' ? null : new Date(),
            },
            update: {
              durationSeconds: input.durationSeconds ?? undefined,
              languageDetected: input.languageDetected ?? undefined,
              outcome: derivedOutcome,
              sentiment: input.sentiment ?? undefined,
              escalatedToHuman: isEscalationEvent ? true : undefined,
              escalationReason: input.escalationReason ?? undefined,
              recordingUrl: input.recordingUrl || undefined,
              aiSummary: input.aiSummary || undefined,
              transcript: input.transcript || undefined,
              endedAt: input.eventType === 'CALL_STARTED' ? undefined : new Date(),
            },
          });
        } else {
          await tx.callLog.create({
            data: {
              id: `CALL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
              leadId,
              locationId: targetLocation.id,
              seoNumberId: matchedSeo?.id ?? null,
              callerPhone: formattedCaller,
              dialedNumber:
                matchedSeo?.publishedPhone || input.dialedNumber || targetLocation.phone,
              durationSeconds: input.durationSeconds ?? 0,
              languageDetected: input.languageDetected || 'Hinglish',
              outcome: derivedOutcome,
              sentiment: input.sentiment || 'CALM',
              escalatedToHuman: isEscalationEvent,
              escalationReason: input.escalationReason || null,
              recordingUrl: input.recordingUrl || null,
              aiSummary: input.aiSummary || null,
              transcript: input.transcript || null,
              endedAt: input.eventType === 'CALL_STARTED' ? null : new Date(),
            },
          });
        }
      }

      return tx.lead.findUniqueOrThrow({
        where: { id: leadId! },
        include: {
          callLogs: { orderBy: { startedAt: 'desc' }, take: 10 },
        },
      });
    });

    const escalationBrief = buildEscalationBrief({
      branchName: targetLocation.name,
      callerPhone: resultLead.callerPhone,
      customerName: resultLead.customerName,
      petName: resultLead.petName,
      serviceInterest: resultLead.serviceInterest,
      visitMode: resultLead.visitMode,
      escalationReason: resultLead.escalationReason,
      pickupMapUrl: resultLead.pickupMapUrl,
      aiSummary: resultLead.aiSummary,
    });

    return jsonNoStore(
      {
        lead: serializeLead(resultLead),
        routing: {
          locationId: targetLocation.id,
          branchName: targetLocation.name,
          siteMapUrl: matchedSeo?.siteMapUrl ?? null,
          managerEscalationPhone: matchedSeo?.managerEscalationPhone ?? targetLocation.phone,
          ambulanceDispatchPhone:
            matchedSeo?.ambulanceDispatchPhone ??
            matchedSeo?.managerEscalationPhone ??
            targetLocation.phone,
          voiceMode: matchedSeo?.voiceMode ?? 'OWNER_GREETING_WHATSAPP',
        },
        escalationBrief,
      },
      200
    );
  } catch (err) {
    return handleApiError(err);
  }
}

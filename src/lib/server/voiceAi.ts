import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import type {
  CallLog as PrismaCallLog,
  Lead as PrismaLead,
  Location as PrismaLocation,
  SeoNumber as PrismaSeoNumber,
} from '@prisma/client';
import type { CallLogRecord, LeadRecord, SeoNumberRecord } from '../types';

export function normalizePhoneDigits(phone?: string | null): string {
  if (!phone) return '';
  return phone.replace(/[^0-9]/g, '');
}

export function getPhoneLast10(phone?: string | null): string {
  const digits = normalizePhoneDigits(phone);
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function formatIndianPhone(phone: string): string {
  const trimmed = phone.trim();
  const digits = normalizePhoneDigits(trimmed);
  if (digits.length === 10) return `+91 ${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2)}`;
  return trimmed;
}

/**
 * Constant-time verification of the server-to-server Voice AI / Telephony webhook secret.
 * Accepts either `x-voice-api-key: <secret>` or `Authorization: Bearer <secret>`.
 */
export function hasValidVoiceApiSecret(request: NextRequest | Request): boolean {
  const configured = (process.env.VOICE_API_SECRET || '').trim();
  if (!configured || configured.length < 16) {
    return false;
  }

  const headerKey = request.headers.get('x-voice-api-key')?.trim();
  const authHeader = request.headers.get('authorization')?.trim();
  const bearerKey = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : undefined;

  const candidate = headerKey || bearerKey;
  if (!candidate) return false;

  const expectedBuf = Buffer.from(configured, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

export function serializeSeoNumber(
  seo: PrismaSeoNumber & { location?: Pick<PrismaLocation, 'name' | 'code'> | null }
): SeoNumberRecord {
  return {
    id: seo.id,
    label: seo.label,
    seoSource: seo.seoSource,
    publishedPhone: seo.publishedPhone,
    virtualDid: seo.virtualDid ?? undefined,
    locationId: seo.locationId,
    locationName: seo.location?.name,
    locationCode: seo.location?.code,
    siteMapUrl: seo.siteMapUrl ?? undefined,
    managerEscalationPhone: seo.managerEscalationPhone,
    ambulanceDispatchPhone: seo.ambulanceDispatchPhone ?? undefined,
    voiceMode: seo.voiceMode,
    active: seo.active,
  };
}

export function serializeCallLog(log: PrismaCallLog): CallLogRecord {
  return {
    id: log.id,
    externalCallId: log.externalCallId ?? undefined,
    leadId: log.leadId,
    locationId: log.locationId,
    seoNumberId: log.seoNumberId ?? undefined,
    callerPhone: log.callerPhone,
    dialedNumber: log.dialedNumber ?? undefined,
    durationSeconds: log.durationSeconds,
    languageDetected: log.languageDetected,
    outcome: log.outcome,
    sentiment: log.sentiment,
    escalatedToHuman: log.escalatedToHuman,
    escalationReason: log.escalationReason ?? undefined,
    recordingUrl: log.recordingUrl ?? undefined,
    aiSummary: log.aiSummary ?? undefined,
    transcript: log.transcript ?? undefined,
    startedAt: log.startedAt.toISOString(),
    endedAt: log.endedAt?.toISOString(),
  };
}

export function serializeLead(
  lead: PrismaLead & { callLogs?: PrismaCallLog[] }
): LeadRecord {
  return {
    id: lead.id,
    locationId: lead.locationId,
    locationName: lead.locationName,
    seoNumberId: lead.seoNumberId ?? undefined,
    seoSourceLabel: lead.seoSourceLabel,
    dialedNumber: lead.dialedNumber ?? undefined,
    callerPhone: lead.callerPhone,
    whatsappNumber: lead.whatsappNumber,
    customerName: lead.customerName ?? undefined,
    petName: lead.petName ?? undefined,
    petType: lead.petType ?? undefined,
    serviceInterest: lead.serviceInterest ?? undefined,
    visitMode: lead.visitMode,
    languageDetected: lead.languageDetected,
    quotedAmount: lead.quotedAmount ?? undefined,
    pickupAddress: lead.pickupAddress ?? undefined,
    pickupLatitude: lead.pickupLatitude ?? undefined,
    pickupLongitude: lead.pickupLongitude ?? undefined,
    pickupMapUrl: lead.pickupMapUrl ?? undefined,
    ambulanceDispatchedAt: lead.ambulanceDispatchedAt?.toISOString(),
    sitePinSentAt: lead.sitePinSentAt?.toISOString(),
    sentiment: lead.sentiment,
    escalatedToHuman: lead.escalatedToHuman,
    escalationReason: lead.escalationReason ?? undefined,
    status: lead.status,
    aiSummary: lead.aiSummary ?? undefined,
    notes: lead.notes ?? undefined,
    convertedBookingId: lead.convertedBookingId ?? undefined,
    lastCallAt: lead.lastCallAt.toISOString(),
    createdAt: lead.createdAt.toISOString(),
    callLogs: lead.callLogs ? lead.callLogs.map(serializeCallLog) : undefined,
  };
}

export function buildPickupMapUrl(lat?: number | null, lng?: number | null): string | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildEscalationBrief(params: {
  branchName: string;
  callerPhone: string;
  customerName?: string | null;
  petName?: string | null;
  serviceInterest?: string | null;
  visitMode: string;
  escalationReason?: string | null;
  pickupMapUrl?: string | null;
  aiSummary?: string | null;
}): string {
  const lines = [
    `[URGENT ${params.visitMode === 'AMBULANCE_REQUIRED' ? 'AMBULANCE / ' : ''}SUPPORT BRIEF — ${params.branchName}]`,
    `Caller: ${params.customerName || 'Pet Parent'} (${params.callerPhone})`,
    params.petName ? `Pet: ${params.petName}` : '',
    params.serviceInterest ? `Service: ${params.serviceInterest}` : '',
    `Visit Mode: ${params.visitMode.replace(/_/g, ' ')}`,
    params.escalationReason ? `Reason: ${params.escalationReason}` : '',
    params.pickupMapUrl ? `Customer GPS Pin: ${params.pickupMapUrl}` : '',
    params.aiSummary ? `Summary: ${params.aiSummary}` : '',
  ].filter(Boolean);

  return lines.join('\n');
}

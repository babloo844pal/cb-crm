import { NextRequest, NextResponse } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { checkRateLimit } from './rateLimit';
import type {
  NamePlateSubscription as FrontendSubscription,
  SubscriptionStatus,
} from '../types';

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getClientIp(request: NextRequest | Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export function enforceRateLimit(
  request: NextRequest | Request,
  bucket: string,
  limit = 120,
  windowMs = 60_000
): void {
  const ip = getClientIp(request);
  const res = checkRateLimit(`${bucket}:${ip}`, limit, windowMs);
  if (!res.allowed) {
    throw new HttpError(
      429,
      `Too many requests. Please retry after ${res.retryAfterSeconds} seconds.`,
      'RATE_LIMITED'
    );
  }
}

/**
 * CSRF defense-in-depth for state-changing requests (POST/PATCH/PUT/DELETE).
 * Ensures browser requests originate from the same host.
 */
export function assertSameOrigin(request: NextRequest | Request): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return;
  }

  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');

  if (!host) {
    throw new HttpError(400, 'Missing Host header.', 'INVALID_HOST');
  }

  const normalizedHost = host.toLowerCase();

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== normalizedHost) {
        throw new HttpError(403, 'Cross-origin request blocked.', 'CSRF_ORIGIN_MISMATCH');
      }
      return;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(403, 'Malformed Origin header.', 'CSRF_INVALID_ORIGIN');
    }
  }

  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (refererHost !== normalizedHost) {
        throw new HttpError(403, 'Cross-origin referer blocked.', 'CSRF_REFERER_MISMATCH');
      }
      return;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(403, 'Malformed Referer header.', 'CSRF_INVALID_REFERER');
    }
  }

  // Reject browser fetch without Origin/Referer when Sec-Fetch-Site indicates cross-site
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    throw new HttpError(403, 'Cross-site request blocked.', 'CSRF_SEC_FETCH_BLOCKED');
  }
}

export async function parseJsonBody<T>(
  request: Request,
  schema: { parse: (input: unknown) => T },
  maxBytes = 100_000
): Promise<T> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new HttpError(413, 'Request payload too large.', 'PAYLOAD_TOO_LARGE');
  }

  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > maxBytes) {
      throw new HttpError(413, 'Request payload too large.', 'PAYLOAD_TOO_LARGE');
    }
    raw = text ? JSON.parse(text) : {};
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'Invalid JSON request body.', 'INVALID_JSON');
  }

  return schema.parse(raw);
}

export function jsonNoStore(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
    },
  });
}

export function handleApiError(err: unknown): NextResponse {
  // Let Next.js internal control-flow exceptions (e.g., NEXT_PRERENDER_INTERRUPTED) propagate cleanly
  unstable_rethrow(err);

  if (err instanceof HttpError) {
    return jsonNoStore({ error: err.message, code: err.code }, err.status);
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}`
      : 'Validation failed.';
    return jsonNoStore(
      {
        error: message,
        code: 'VALIDATION_ERROR',
        issues: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
      400
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target)
        ? err.meta.target.join(', ')
        : String(err.meta?.target ?? 'record');
      if (target.includes('burialPlotKey')) {
        return jsonNoStore(
          {
            error: 'This grave plot is already occupied. Please select an available plot.',
            code: 'PLOT_ALREADY_OCCUPIED',
          },
          409
        );
      }
      if (target.includes('email')) {
        return jsonNoStore(
          { error: 'A staff member with this email already exists.', code: 'DUPLICATE_EMAIL' },
          409
        );
      }
      if (target.includes('code')) {
        return jsonNoStore(
          { error: 'A branch with this location code already exists.', code: 'DUPLICATE_CODE' },
          409
        );
      }
      return jsonNoStore(
        { error: 'A conflicting record already exists.', code: 'CONFLICT' },
        409
      );
    }

    if (err.code === 'P2025') {
      return jsonNoStore({ error: 'Requested record not found.', code: 'NOT_FOUND' }, 404);
    }

    if (err.code === 'P2003') {
      return jsonNoStore(
        { error: 'Referenced resource does not exist or cannot be removed while in use.', code: 'FOREIGN_KEY_ERROR' },
        400
      );
    }
  }

  console.error('[API Error]', err);
  return jsonNoStore(
    { error: 'Internal server error. Please try again later.', code: 'INTERNAL_ERROR' },
    500
  );
}

/**
 * Formats YYYY-MM-DD in UTC for consistent date comparisons.
 */
export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addYearsIsoDate(baseIsoDate: string, years: number): string {
  return addMonthsIsoDate(baseIsoDate, years * 12);
}

/**
 * Adds exact calendar months in UTC, clamping end-of-month dates cleanly
 * (e.g. 2026-01-31 + 1 month -> 2026-02-28).
 */
export function addMonthsIsoDate(baseIsoDate: string, months: number): string {
  const parts = baseIsoDate.split('-').map(Number);
  const year = parts.length === 3 && !parts.some(Number.isNaN) ? parts[0] : new Date().getUTCFullYear();
  const monthIndex = parts.length === 3 && !parts.some(Number.isNaN) ? parts[1] - 1 : new Date().getUTCMonth();
  const day = parts.length === 3 && !parts.some(Number.isNaN) ? parts[2] : new Date().getUTCDate();

  const totalMonths = monthIndex + months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay)).toISOString().slice(0, 10);
}

export function formatDurationLabel(months: number): string {
  const safe = Math.max(1, Math.round(months));
  const years = Math.floor(safe / 12);
  const remMonths = safe % 12;

  if (years > 0 && remMonths === 0) {
    return years === 1 ? '1 Year' : `${years} Years`;
  }
  if (years === 0) {
    return remMonths === 1 ? '1 Month' : `${remMonths} Months`;
  }
  const yPart = years === 1 ? '1 Year' : `${years} Years`;
  const mPart = remMonths === 1 ? '1 Month' : `${remMonths} Months`;
  return `${yPart} ${mPart}`;
}

export function computeDaysUntilExpiry(expiryDateStr: string): number {
  const today = new Date(`${getTodayIsoDate()}T00:00:00.000Z`).getTime();
  const expiry = new Date(`${expiryDateStr}T00:00:00.000Z`).getTime();
  if (Number.isNaN(expiry)) return 0;
  return Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
}

export function serializeSubscription(sub: {
  id: string;
  bookingId: string | null;
  locationId: string;
  locationName: string;
  tagSerial: string;
  qrCodeUrl: string | null;
  petName: string;
  customerName: string;
  customerPhone: string;
  whatsappNumber: string;
  plotSector: string;
  plotNumber: string;
  amountPaid: number;
  allotmentDate: string;
  expiryDate: string;
  status: string;
  lastRenewedAt: Date | null;
  lastReminderSentAt: Date | null;
  workOrderIssued: boolean;
  installedBy: string | null;
  installationDate: string | null;
}): FrontendSubscription {
  const todayStr = getTodayIsoDate();
  const daysUntilExpiry = computeDaysUntilExpiry(sub.expiryDate);
  const isAllottedToday = sub.allotmentDate === todayStr;
  const isRenewedToday =
    sub.lastRenewedAt !== null && sub.lastRenewedAt.toISOString().slice(0, 10) === todayStr;

  let derivedStatus: SubscriptionStatus = 'ACTIVE';
  if (daysUntilExpiry < 0) {
    derivedStatus = 'EXPIRED';
  } else if (isRenewedToday) {
    derivedStatus = 'RENEWED_TODAY';
  } else if (isAllottedToday) {
    derivedStatus = 'ALLOTTED_TODAY';
  } else if (daysUntilExpiry <= 30) {
    derivedStatus = 'EXPIRING_SOON';
  }

  return {
    id: sub.id,
    bookingId: sub.bookingId ?? undefined,
    locationId: sub.locationId,
    locationName: sub.locationName,
    tagSerial: sub.tagSerial,
    qrCodeUrl: sub.qrCodeUrl ?? undefined,
    petName: sub.petName,
    customerName: sub.customerName,
    customerPhone: sub.customerPhone,
    whatsappNumber: sub.whatsappNumber,
    plotSector: sub.plotSector,
    plotNumber: sub.plotNumber,
    amountPaid: sub.amountPaid,
    allotmentDate: sub.allotmentDate,
    expiryDate: sub.expiryDate,
    daysUntilExpiry,
    status: derivedStatus,
    isAllottedToday,
    isRenewedToday,
    lastReminderSentAt: sub.lastReminderSentAt?.toISOString(),
    workOrderIssued: sub.workOrderIssued,
    installedBy: sub.installedBy ?? undefined,
    installationDate: sub.installationDate ?? undefined,
  };
}

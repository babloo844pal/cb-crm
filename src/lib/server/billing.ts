import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import type {
  BillRecord,
  BillSourceType,
  BillingSummaryStats,
  BillsAccountingResponse,
  DateWiseAccountingRow,
  LocationWiseAccountingRow,
  PublicBillRecord,
  ServiceType,
  ServiceWiseAccountingRow,
} from '../types';

/**
 * Returns Indian Financial Year (April 1 – March 31), e.g. "2026-27" and short "26-27".
 */
export function getIndianFinancialYear(date = new Date()): {
  full: string;
  short: string;
} {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  return {
    full: `${startYear}-${String(endYear).slice(-2)}`,
    short: `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return `${TENS[ten]}${one ? ` ${ONES[one]}` : ''}`;
}

function threeDigitsToWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

/**
 * Converts a non-negative rupee integer into Indian numbering words.
 * Example: 11500 -> "Rupees Eleven Thousand Five Hundred Only"
 */
export function numberToIndianWords(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n === 0) return 'Rupees Zero Only';

  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const remainder = n % 1_000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${numberToIndianWordsRaw(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (remainder > 0) parts.push(threeDigitsToWords(remainder));

  return `Rupees ${parts.join(' ')} Only`;
}

function numberToIndianWordsRaw(n: number): string {
  if (n < 100) return twoDigitsToWords(n);
  if (n < 1000) return threeDigitsToWords(n);
  return String(n);
}

export interface CreateBillLineItemInput {
  serviceId?: string | null;
  itemName: string;
  itemCategory: string;
  quantity?: number;
  unitPrice: number;
}

export interface CreateBillParams {
  sourceType: BillSourceType;
  location: {
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
  };
  bookingId?: string | null;
  subscriptionId?: string | null;
  renewalId?: string | null;
  customerName: string;
  customerPhone: string;
  whatsappNumber: string;
  customerEmail?: string | null;
  customerAddress: string;
  petName: string;
  petType: string;
  petBreed?: string | null;
  serviceType?: ServiceType | null;
  tagSerial?: string | null;
  qrCodeUrl?: string | null;
  comboPackageName?: string | null;
  lineItems: CreateBillLineItemInput[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
  billDate: string;
  issuedAt?: Date;
  issuedByUserId?: string | null;
  issuedByStaff: string;
  notes?: string | null;
}

export type PrismaBillWithItems = Prisma.BillGetPayload<{
  include: { lineItems: true };
}>;

/**
 * Allocates a concurrency-safe sequential Financial-Year Bill Number inside an existing Prisma transaction.
 * Format (<= 16 chars): e.g. "SPH/26-27/0001"
 */
async function allocateSequentialBillNumber(
  tx: Prisma.TransactionClient,
  locationId: string,
  locationCode: string,
  fyFull: string,
  fyShort: string
): Promise<string> {
  const seq = await tx.billSequence.upsert({
    where: {
      locationId_financialYear: {
        locationId,
        financialYear: fyFull,
      },
    },
    create: {
      id: `SEQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      locationId,
      financialYear: fyFull,
      lastNumber: 1,
    },
    update: {
      lastNumber: { increment: 1 },
    },
  });

  const prefix =
    locationCode
      .replace(/[^A-Z0-9]/gi, '')
      .slice(0, 4)
      .toUpperCase() || 'PP';
  const padded = String(seq.lastNumber).padStart(4, '0');
  return `${prefix}/${fyShort}/${padded}`;
}

export async function createBillInTransaction(
  tx: Prisma.TransactionClient,
  params: CreateBillParams
): Promise<PrismaBillWithItems> {
  const parsedBillDate = /^\d{4}-\d{2}-\d{2}$/.test(params.billDate)
    ? new Date(`${params.billDate}T00:00:00.000Z`)
    : new Date();
  const fy = getIndianFinancialYear(
    Number.isNaN(parsedBillDate.getTime()) ? new Date() : parsedBillDate
  );
  const billNumber = await allocateSequentialBillNumber(
    tx,
    params.location.id,
    params.location.code,
    fy.full,
    fy.short
  );

  const billId = `BILL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const publicToken = crypto.randomBytes(32).toString('hex');
  const amountInWords = numberToIndianWords(params.totalAmount);

  return tx.bill.create({
    data: {
      id: billId,
      billNumber,
      financialYear: `FY ${fy.full}`,
      sourceType: params.sourceType,
      status: 'PAID',
      locationId: params.location.id,
      locationName: params.location.name,
      locationCode: params.location.code,
      locationAddress: params.location.address,
      locationPhone: params.location.phone,
      bookingId: params.bookingId ?? null,
      subscriptionId: params.subscriptionId ?? null,
      renewalId: params.renewalId ?? null,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      whatsappNumber: params.whatsappNumber,
      customerEmail: params.customerEmail ?? null,
      customerAddress: params.customerAddress,
      petName: params.petName,
      petType: params.petType,
      petBreed: params.petBreed ?? null,
      serviceType: params.serviceType ?? null,
      tagSerial: params.tagSerial ?? null,
      qrCodeUrl: params.qrCodeUrl ?? null,
      comboPackageName: params.comboPackageName ?? null,
      subtotal: params.subtotal,
      discountAmount: Math.max(0, params.discountAmount),
      totalAmount: params.totalAmount,
      amountInWords,
      paymentMethod: params.paymentMethod,
      billDate: params.billDate,
      ...(params.issuedAt ? { issuedAt: params.issuedAt } : {}),
      issuedByUserId: params.issuedByUserId ?? null,
      issuedByStaff: params.issuedByStaff,
      notes: params.notes ?? null,
      publicToken,
      lineItems: {
        create: params.lineItems.map((item, idx) => {
          const qty = item.quantity ?? 1;
          return {
            id: `BLI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            serviceId: item.serviceId ?? null,
            itemName: item.itemName,
            itemCategory: item.itemCategory,
            quantity: qty,
            unitPrice: item.unitPrice,
            lineTotal: item.unitPrice * qty,
            sortOrder: idx,
          };
        }),
      },
    },
    include: {
      lineItems: {
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
}

export function serializeBill(bill: PrismaBillWithItems): BillRecord {
  return {
    id: bill.id,
    billNumber: bill.billNumber,
    financialYear: bill.financialYear,
    sourceType: bill.sourceType,
    status: bill.status,
    locationId: bill.locationId,
    locationName: bill.locationName,
    locationCode: bill.locationCode,
    locationAddress: bill.locationAddress,
    locationPhone: bill.locationPhone,
    bookingId: bill.bookingId ?? undefined,
    subscriptionId: bill.subscriptionId ?? undefined,
    renewalId: bill.renewalId ?? undefined,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
    whatsappNumber: bill.whatsappNumber,
    customerEmail: bill.customerEmail ?? undefined,
    customerAddress: bill.customerAddress,
    petName: bill.petName,
    petType: bill.petType,
    petBreed: bill.petBreed ?? undefined,
    serviceType: bill.serviceType ?? undefined,
    tagSerial: bill.tagSerial ?? undefined,
    qrCodeUrl: bill.qrCodeUrl ?? undefined,
    comboPackageName: bill.comboPackageName ?? undefined,
    subtotal: bill.subtotal,
    discountAmount: bill.discountAmount,
    totalAmount: bill.totalAmount,
    amountInWords: bill.amountInWords,
    paymentMethod: bill.paymentMethod,
    billDate: bill.billDate,
    issuedAt: bill.issuedAt.toISOString(),
    issuedByStaff: bill.issuedByStaff,
    notes: bill.notes ?? undefined,
    publicToken: bill.publicToken,
    whatsappSentAt: bill.whatsappSentAt?.toISOString(),
    cancelledAt: bill.cancelledAt?.toISOString(),
    cancelReason: bill.cancelReason ?? undefined,
    cancelledByStaff: bill.cancelledByStaff ?? undefined,
    lineItems: bill.lineItems
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((li) => ({
        id: li.id,
        serviceId: li.serviceId ?? undefined,
        itemName: li.itemName,
        itemCategory: li.itemCategory,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        lineTotal: li.lineTotal,
        sortOrder: li.sortOrder,
      })),
  };
}

/**
 * Sanitized read-only bill view for unauthenticated customer WhatsApp links (/bill/[token]).
 * Strips internal staff names, internal IDs, and internal notes.
 */
export function serializePublicBill(bill: PrismaBillWithItems): PublicBillRecord {
  const full = serializeBill(bill);
  return {
    billNumber: full.billNumber,
    financialYear: full.financialYear,
    sourceType: full.sourceType,
    status: full.status,
    locationName: full.locationName,
    locationCode: full.locationCode,
    locationAddress: full.locationAddress,
    locationPhone: full.locationPhone,
    customerName: full.customerName,
    customerPhone: full.customerPhone,
    customerAddress: full.customerAddress,
    petName: full.petName,
    petType: full.petType,
    petBreed: full.petBreed,
    serviceType: full.serviceType,
    tagSerial: full.tagSerial,
    qrCodeUrl: full.qrCodeUrl,
    comboPackageName: full.comboPackageName,
    subtotal: full.subtotal,
    discountAmount: full.discountAmount,
    totalAmount: full.totalAmount,
    amountInWords: full.amountInWords,
    paymentMethod: full.paymentMethod,
    billDate: full.billDate,
    issuedAt: full.issuedAt,
    cancelledAt: full.cancelledAt,
    cancelReason: full.cancelReason,
    lineItems: full.lineItems,
  };
}

export function buildAccountingReport(
  bills: BillRecord[],
  serviceFilter?: string | null
): BillsAccountingResponse {
  const summary: BillingSummaryStats = {
    totalBills: bills.length,
    paidBills: 0,
    cancelledBills: 0,
    grossSubtotal: 0,
    totalDiscount: 0,
    netCollected: 0,
    cashCollected: 0,
    digitalCollected: 0,
  };

  const dateMap = new Map<string, DateWiseAccountingRow>();
  const locMap = new Map<string, LocationWiseAccountingRow>();
  const srvMap = new Map<string, ServiceWiseAccountingRow>();

  for (const bill of bills) {
    if (bill.status === 'CANCELLED') {
      summary.cancelledBills += 1;
      continue;
    }

    summary.paidBills += 1;
    summary.grossSubtotal += bill.subtotal;
    summary.totalDiscount += bill.discountAmount;
    summary.netCollected += bill.totalAmount;

    const isCash = bill.paymentMethod === 'CASH';
    if (isCash) {
      summary.cashCollected += bill.totalAmount;
    } else {
      summary.digitalCollected += bill.totalAmount;
    }

    // Date-wise aggregation
    const dateRow = dateMap.get(bill.billDate) ?? {
      date: bill.billDate,
      billCount: 0,
      cashAmount: 0,
      digitalAmount: 0,
      discountAmount: 0,
      totalCollected: 0,
    };
    dateRow.billCount += 1;
    dateRow.discountAmount += bill.discountAmount;
    dateRow.totalCollected += bill.totalAmount;
    if (isCash) dateRow.cashAmount += bill.totalAmount;
    else dateRow.digitalAmount += bill.totalAmount;
    dateMap.set(bill.billDate, dateRow);

    // Location-wise aggregation
    const locRow = locMap.get(bill.locationId) ?? {
      locationId: bill.locationId,
      locationName: bill.locationName,
      locationCode: bill.locationCode,
      billCount: 0,
      cashAmount: 0,
      digitalAmount: 0,
      totalCollected: 0,
    };
    locRow.billCount += 1;
    locRow.totalCollected += bill.totalAmount;
    if (isCash) locRow.cashAmount += bill.totalAmount;
    else locRow.digitalAmount += bill.totalAmount;
    locMap.set(bill.locationId, locRow);

    // Service / Product-wise aggregation (proportional discount allocation)
    const discountRatio =
      bill.subtotal > 0 ? Math.max(0, bill.totalAmount / bill.subtotal) : 1;

    for (const item of bill.lineItems) {
      if (
        serviceFilter &&
        serviceFilter !== 'ALL' &&
        item.serviceId !== serviceFilter &&
        item.itemCategory !== serviceFilter
      ) {
        continue;
      }

      const key = item.serviceId || `${item.itemCategory}:${item.itemName}`;
      const srvRow = srvMap.get(key) ?? {
        serviceKey: key,
        itemName: item.itemName,
        itemCategory: item.itemCategory,
        quantitySold: 0,
        billCount: 0,
        grossAmount: 0,
        estimatedNetAmount: 0,
      };
      srvRow.quantitySold += item.quantity;
      srvRow.billCount += 1;
      srvRow.grossAmount += item.lineTotal;
      srvRow.estimatedNetAmount += Math.round(item.lineTotal * discountRatio);
      srvMap.set(key, srvRow);
    }
  }

  return {
    bills,
    summary,
    dateWise: Array.from(dateMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    locationWise: Array.from(locMap.values()).sort(
      (a, b) => b.totalCollected - a.totalCollected
    ),
    serviceWise: Array.from(srvMap.values()).sort(
      (a, b) => b.estimatedNetAmount - a.estimatedNetAmount
    ),
  };
}

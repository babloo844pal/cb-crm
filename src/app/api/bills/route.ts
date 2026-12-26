import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth, resolveScopedLocationId } from '@/lib/server/auth';
import { enforceRateLimit, handleApiError, jsonNoStore } from '@/lib/server/security';
import { buildAccountingReport, serializeBill } from '@/lib/server/billing';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'bills:get', 120, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });

    const sp = request.nextUrl.searchParams;
    const requestedLoc = sp.get('locationId');
    const scopedLocId = resolveScopedLocationId(user, requestedLoc);

    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');
    const serviceFilter = sp.get('serviceId');
    const paymentMethod = sp.get('paymentMethod');
    const status = sp.get('status');
    const q = (sp.get('q') || '').trim();

    const where: Prisma.BillWhereInput = {};

    if (scopedLocId !== 'ALL') {
      where.locationId = scopedLocId;
    }

    if (startDate && ISO_DATE_RE.test(startDate)) {
      where.billDate = {
        ...(typeof where.billDate === 'object' ? where.billDate : {}),
        gte: startDate,
      };
    }

    if (endDate && ISO_DATE_RE.test(endDate)) {
      where.billDate = {
        ...(typeof where.billDate === 'object' ? where.billDate : {}),
        lte: endDate,
      };
    }

    if (
      paymentMethod &&
      ['CASH', 'QR_CODE', 'WHATSAPP_PAY_LINK', 'ONLINE_UPI'].includes(paymentMethod)
    ) {
      where.paymentMethod = paymentMethod as 'CASH' | 'QR_CODE' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
    }

    if (status && ['PAID', 'CANCELLED'].includes(status)) {
      where.status = status as 'PAID' | 'CANCELLED';
    }

    if (serviceFilter && serviceFilter !== 'ALL') {
      where.lineItems = {
        some: {
          OR: [{ serviceId: serviceFilter }, { itemCategory: serviceFilter }],
        },
      };
    }

    if (q) {
      where.OR = [
        { billNumber: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
        { petName: { contains: q } },
        { tagSerial: { contains: q } },
      ];
    }

    const rawBills = await prisma.bill.findMany({
      where,
      include: {
        lineItems: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ billDate: 'desc' }, { issuedAt: 'desc' }],
      take: 1000,
    });

    const serialized = rawBills.map(serializeBill);
    const report = buildAccountingReport(serialized, serviceFilter);

    return jsonNoStore(report);
  } catch (err) {
    return handleApiError(err);
  }
}

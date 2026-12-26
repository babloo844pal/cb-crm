import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireAuth, resolveScopedLocationId } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
  serializeSubscription,
} from '@/lib/server/security';
import {
  computeRevenueStats,
  serializeAuditLog,
  serializeBooking,
  serializeCombo,
  serializeLocation,
  serializeService,
  serializeUser,
} from '@/lib/server/serializers';
import { serializeBill } from '@/lib/server/billing';
import { serializeLead, serializeSeoNumber } from '@/lib/server/voiceAi';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'bootstrap:get', 120, 60_000);
    const user = await requireAuth(request);

    const requestedLoc = request.nextUrl.searchParams.get('locationId');
    const scopedLocId = resolveScopedLocationId(user, requestedLoc);
    const locWhere = scopedLocId === 'ALL' ? {} : { locationId: scopedLocId };

    // Locations visible to user (Super Admin / Admin see all; Manager / Operator see only their assigned branch)
    const locationWhere = isAdminRole(user.role)
      ? {}
      : { id: user.assignedLocationId! };

    const [locationsRaw, servicesRaw, combosRaw] = await Promise.all([
      prisma.location.findMany({
        where: locationWhere,
        orderBy: { createdAt: 'asc' },
      }),
      prisma.serviceItem.findMany({
        orderBy: { createdAt: 'asc' },
      }),
      prisma.comboPackage.findMany({
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // OPERATOR only needs branch info, catalog, and recent branch bookings/bills
    if (user.role === 'OPERATOR') {
      const [branchBookingsRaw, branchBillsRaw] = await Promise.all([
        prisma.customerBooking.findMany({
          where: { locationId: user.assignedLocationId! },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.bill.findMany({
          where: { locationId: user.assignedLocationId! },
          include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { issuedAt: 'desc' },
          take: 50,
        }),
      ]);

      return jsonNoStore({
        user,
        locations: locationsRaw.map(serializeLocation),
        services: servicesRaw.filter((s) => s.active).map(serializeService),
        combos: combosRaw.filter((c) => c.active).map(serializeCombo),
        bookings: branchBookingsRaw.map(serializeBooking),
        bills: branchBillsRaw.map(serializeBill),
        subscriptions: [],
        auditLogs: [],
        users: [],
        seoNumbers: [],
        leads: [],
        stats: {
          todayCollection: 0,
          sevenDaysCollection: 0,
          fifteenDaysCollection: 0,
          thirtyDaysCollection: 0,
          totalAllottedToday: 0,
          totalRenewedToday: 0,
          expiringIn1Day: 0,
          expiringIn7Days: 0,
          expiringIn15Days: 0,
          expiringIn30Days: 0,
        },
      });
    }

    // SUPER_ADMIN, ADMIN and MANAGER get branch-scoped operational data & real DB stats
    const [
      bookingsRaw,
      billsRaw,
      subscriptionsRaw,
      auditLogsRaw,
      stats,
      usersRaw,
      seoNumbersRaw,
      leadsRaw,
    ] = await Promise.all([
      prisma.customerBooking.findMany({
        where: locWhere,
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      prisma.bill.findMany({
        where: locWhere,
        include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { issuedAt: 'desc' },
        take: 500,
      }),
      prisma.namePlateSubscription.findMany({
        where: locWhere,
        orderBy: { expiryDate: 'asc' },
        take: 500,
      }),
      prisma.auditLog.findMany({
        where: locWhere,
        orderBy: { scannedAt: 'desc' },
        take: 200,
      }),
      computeRevenueStats(scopedLocId),
      isAdminRole(user.role)
        ? prisma.user.findMany({ orderBy: { createdAt: 'asc' } })
        : Promise.resolve([]),
      prisma.seoNumber.findMany({
        where: locWhere,
        include: { location: { select: { name: true, code: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.lead.findMany({
        where: locWhere,
        include: { callLogs: { orderBy: { startedAt: 'desc' }, take: 5 } },
        orderBy: { lastCallAt: 'desc' },
        take: 250,
      }),
    ]);

    return jsonNoStore({
      user,
      locations: locationsRaw.map(serializeLocation),
      services: servicesRaw.map(serializeService),
      combos: combosRaw.map(serializeCombo),
      bookings: bookingsRaw.map(serializeBooking),
      bills: billsRaw.map(serializeBill),
      subscriptions: subscriptionsRaw.map(serializeSubscription),
      auditLogs: auditLogsRaw.map(serializeAuditLog),
      users: usersRaw.map(serializeUser),
      seoNumbers: seoNumbersRaw.map(serializeSeoNumber),
      leads: leadsRaw.map(serializeLead),
      stats,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

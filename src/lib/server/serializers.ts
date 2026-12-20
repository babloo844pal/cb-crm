import type {
  Location as PrismaLocation,
  ServiceItem as PrismaServiceItem,
  ComboPackage as PrismaComboPackage,
  CustomerBooking as PrismaBooking,
  AuditLog as PrismaAuditLog,
  User as PrismaUser,
} from '@prisma/client';
import type {
  AppUser,
  AuditLog,
  ComboPackage,
  CustomerBooking,
  Location,
  RevenueStats,
  ServiceItem,
  ServiceType,
} from '../types';
import { prisma } from './prisma';
import { serializeSubscription } from './security';

export function serializeLocation(loc: PrismaLocation): Location {
  const rawServices = Array.isArray(loc.supportedServices) ? loc.supportedServices : ['BURIAL'];
  const supportedServices = rawServices.filter(
    (s): s is ServiceType => s === 'BURIAL' || s === 'CREMATION'
  );
  return {
    id: loc.id,
    name: loc.name,
    code: loc.code,
    address: loc.address,
    phone: loc.phone,
    totalPlots: loc.totalPlots,
    occupiedPlots: loc.occupiedPlots,
    availablePlots: loc.availablePlots,
    supportedServices: supportedServices.length > 0 ? supportedServices : ['BURIAL'],
  };
}

export function serializeService(srv: PrismaServiceItem): ServiceItem {
  return {
    id: srv.id,
    name: srv.name,
    description: srv.description,
    price: srv.price,
    category: srv.category,
    isSubscription: srv.isSubscription,
    subscriptionYears: srv.subscriptionYears ?? undefined,
    active: srv.active,
    effectiveFrom: srv.effectiveFrom ?? undefined,
    effectiveTo: srv.effectiveTo ?? undefined,
  };
}

export function serializeCombo(cmb: PrismaComboPackage): ComboPackage {
  const rawIds = Array.isArray(cmb.bundledServiceIds) ? cmb.bundledServiceIds : [];
  return {
    id: cmb.id,
    packageName: cmb.packageName,
    description: cmb.description,
    bundledServiceIds: rawIds.map(String),
    totalOriginalPrice: cmb.totalOriginalPrice,
    comboPrice: cmb.comboPrice,
    savings: cmb.savings,
    includesNamePlate: cmb.includesNamePlate,
    category: cmb.category,
    active: cmb.active,
    effectiveFrom: cmb.effectiveFrom ?? undefined,
    effectiveTo: cmb.effectiveTo ?? undefined,
  };
}

export function serializeBooking(b: PrismaBooking): CustomerBooking {
  const rawIds = Array.isArray(b.selectedServiceIds) ? b.selectedServiceIds : [];
  return {
    id: b.id,
    receiptNo: b.receiptNo,
    locationId: b.locationId,
    locationName: b.locationName,
    serviceType: b.serviceType,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    whatsappNumber: b.whatsappNumber,
    address: b.address,
    petName: b.petName,
    petType: b.petType,
    petBreed: b.petBreed ?? undefined,
    petAge: b.petAge ?? undefined,
    plotSector: b.plotSector,
    plotRow: b.plotRow ?? undefined,
    plotNumber: b.plotNumber,
    selectedServiceIds: rawIds.map(String),
    selectedComboPackageId: b.selectedComboPackageId ?? undefined,
    totalAmount: b.totalAmount,
    paymentMethod: b.paymentMethod,
    paymentStatus: b.paymentStatus,
    bookingDate: b.bookingDate,
    hasNamePlate: b.hasNamePlate,
    createdByStaff: b.createdByStaff,
    notes: b.notes ?? undefined,
  };
}

export function serializeAuditLog(log: PrismaAuditLog): AuditLog {
  return {
    id: log.id,
    locationId: log.locationId,
    tagSerial: log.tagSerial,
    plotSector: log.plotSector,
    plotNumber: log.plotNumber,
    scannedAt: log.scannedAt.toISOString(),
    scannedBy: log.scannedBy,
    statusResult: log.statusResult,
    petName: log.petName,
    actionTaken: log.actionTaken,
    flaggedForRemoval: log.flaggedForRemoval,
  };
}

export function serializeUser(user: PrismaUser): AppUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL ?? undefined,
    role: user.role,
    assignedLocationId: user.assignedLocationId ?? undefined,
    invitedBy: user.invitedBy ?? undefined,
    status: user.status === 'INVITED' ? 'INVITED' : 'ACTIVE',
  };
}

export async function computeRevenueStats(
  scopedLocationId: string | 'ALL'
): Promise<RevenueStats> {
  const locWhere = scopedLocationId === 'ALL' ? {} : { locationId: scopedLocationId };

  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysAgo = (days: number) => new Date(startOfToday.getTime() - (days - 1) * 86_400_000);

  const [bookings30d, renewals30d, rawSubs] = await Promise.all([
    prisma.customerBooking.findMany({
      where: {
        ...locWhere,
        paymentStatus: 'PAID',
        createdAt: { gte: daysAgo(30) },
      },
      select: { totalAmount: true, createdAt: true },
    }),
    prisma.subscriptionRenewal.findMany({
      where: {
        ...locWhere,
        renewedAt: { gte: daysAgo(30) },
      },
      select: { amountPaid: true, renewedAt: true },
    }),
    prisma.namePlateSubscription.findMany({
      where: locWhere,
    }),
  ]);

  const d1 = startOfToday.getTime();
  const d7 = daysAgo(7).getTime();
  const d15 = daysAgo(15).getTime();
  const d30 = daysAgo(30).getTime();

  let todayCollection = 0;
  let sevenDaysCollection = 0;
  let fifteenDaysCollection = 0;
  let thirtyDaysCollection = 0;

  for (const b of bookings30d) {
    const ts = b.createdAt.getTime();
    if (ts >= d30) thirtyDaysCollection += b.totalAmount;
    if (ts >= d15) fifteenDaysCollection += b.totalAmount;
    if (ts >= d7) sevenDaysCollection += b.totalAmount;
    if (ts >= d1) todayCollection += b.totalAmount;
  }

  for (const r of renewals30d) {
    const ts = r.renewedAt.getTime();
    if (ts >= d30) thirtyDaysCollection += r.amountPaid;
    if (ts >= d15) fifteenDaysCollection += r.amountPaid;
    if (ts >= d7) sevenDaysCollection += r.amountPaid;
    if (ts >= d1) todayCollection += r.amountPaid;
  }

  const subs = rawSubs.map(serializeSubscription);

  return {
    todayCollection,
    sevenDaysCollection,
    fifteenDaysCollection,
    thirtyDaysCollection,
    totalAllottedToday: subs.filter((s) => s.isAllottedToday).length,
    totalRenewedToday: subs.filter((s) => s.isRenewedToday).length,
    expiringIn1Day: subs.filter((s) => s.daysUntilExpiry <= 1).length,
    expiringIn7Days: subs.filter((s) => s.daysUntilExpiry <= 7).length,
    expiringIn15Days: subs.filter((s) => s.daysUntilExpiry <= 15).length,
    expiringIn30Days: subs.filter((s) => s.daysUntilExpiry <= 30).length,
  };
}

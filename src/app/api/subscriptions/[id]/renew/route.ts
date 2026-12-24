import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  addYearsIsoDate,
  assertSameOrigin,
  enforceRateLimit,
  getTodayIsoDate,
  handleApiError,
  jsonNoStore,
  serializeSubscription,
} from '@/lib/server/security';
import { createBillInTransaction, serializeBill } from '@/lib/server/billing';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'subscriptions:renew', 30, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const { id } = await context.params;

    const result = await prisma.$transaction(async (tx) => {
      const sub = await tx.namePlateSubscription.findUnique({
        where: { id },
        include: { location: true, booking: true },
      });
      if (!sub) {
        throw new HttpError(404, 'Subscription not found.', 'NOT_FOUND');
      }

      if (!isAdminRole(user.role) && sub.locationId !== user.assignedLocationId) {
        throw new HttpError(
          403,
          'You cannot renew subscriptions outside your assigned branch.',
          'BRANCH_FORBIDDEN'
        );
      }

      // Look up authoritative annual Name Plate renewal fee from DB
      const namePlateSrv = await tx.serviceItem.findFirst({
        where: { category: 'NAME_PLATE', active: true },
        orderBy: { createdAt: 'asc' },
      });
      const renewalAmount = namePlateSrv?.price ?? 5000;
      const itemName = namePlateSrv?.name || '1-Year Pet Name Plate Subscription Renewal';

      const todayStr = getTodayIsoDate();
      // Extend from whichever is later: today or current expiry date
      const baseDate = sub.expiryDate > todayStr ? sub.expiryDate : todayStr;
      const newExpiryDate = addYearsIsoDate(baseDate, 1);

      const updatedSub = await tx.namePlateSubscription.update({
        where: { id: sub.id },
        data: {
          expiryDate: newExpiryDate,
          amountPaid: sub.amountPaid + renewalAmount,
          status: 'RENEWED_TODAY',
          lastRenewedAt: new Date(),
        },
      });

      const renewal = await tx.subscriptionRenewal.create({
        data: {
          id: `RNW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          subscriptionId: sub.id,
          locationId: sub.locationId,
          amountPaid: renewalAmount,
          previousExpiryDate: sub.expiryDate,
          newExpiryDate,
          renewedByUserId: user.uid,
          renewedByStaff: user.displayName,
        },
      });

      // Automatically generate official sequential Bill cum Receipt for the renewal payment
      const renewalBill = await createBillInTransaction(tx, {
        sourceType: 'RENEWAL',
        location: {
          id: sub.location.id,
          name: sub.location.name,
          code: sub.location.code,
          address: sub.location.address,
          phone: sub.location.phone,
        },
        bookingId: sub.bookingId ?? null,
        subscriptionId: sub.id,
        renewalId: renewal.id,
        customerName: sub.customerName,
        customerPhone: sub.customerPhone,
        whatsappNumber: sub.whatsappNumber,
        customerAddress: sub.booking?.address || sub.location.address,
        petName: sub.petName,
        petType: sub.booking?.petType || 'Other',
        petBreed: sub.booking?.petBreed ?? null,
        serviceType: sub.booking?.serviceType ?? 'BURIAL',
        tagSerial: sub.tagSerial,
        qrCodeUrl: sub.qrCodeUrl ?? null,
        lineItems: [
          {
            serviceId: namePlateSrv?.id ?? 'SRV-102',
            itemName: `${itemName} (Valid till ${newExpiryDate})`,
            itemCategory: 'NAME_PLATE',
            quantity: 1,
            unitPrice: renewalAmount,
          },
        ],
        subtotal: renewalAmount,
        discountAmount: 0,
        totalAmount: renewalAmount,
        paymentMethod: 'ONLINE_UPI',
        billDate: todayStr,
        issuedByUserId: user.uid,
        issuedByStaff: user.displayName,
        notes: `Annual Name Plate Renewal extended from ${sub.expiryDate} to ${newExpiryDate}`,
      });

      return { updatedSub, renewalBill };
    });

    return jsonNoStore({
      subscription: serializeSubscription(result.updatedSub),
      bill: serializeBill(result.renewalBill),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import {
  HttpError,
  addMonthsIsoDate,
  assertSameOrigin,
  enforceRateLimit,
  formatDurationLabel,
  getTodayIsoDate,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
  serializeSubscription,
} from '@/lib/server/security';
import { renewSubscriptionSchema } from '@/lib/server/validators';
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
    const input = await parseJsonBody(request, renewSubscriptionSchema);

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

      // Look up active Name Plate service item for catalog reference & tariff comparison
      const namePlateSrv = await tx.serviceItem.findFirst({
        where: { category: 'NAME_PLATE', active: true },
        orderBy: { createdAt: 'asc' },
      });
      const standardAnnualFee = namePlateSrv?.price ?? 5000;
      const standardProRated = Math.round((standardAnnualFee * input.durationMonths) / 12);
      const durationLabel = formatDurationLabel(input.durationMonths);

      const subtotal = input.billedAmount;
      const discountAmount = input.discountAmount;
      const netPayable = subtotal - discountAmount;

      const todayStr = getTodayIsoDate();
      // Extend from whichever is later: today or current expiry date
      const baseDate = sub.expiryDate > todayStr ? sub.expiryDate : todayStr;
      const newExpiryDate = addMonthsIsoDate(baseDate, input.durationMonths);

      const cleanRef = input.paymentReference.trim();
      const cleanRemarks = input.notes.trim();

      const noteParts: string[] = [
        `Renewal Period: ${durationLabel} (${baseDate} to ${newExpiryDate})`,
      ];
      if (cleanRef) {
        noteParts.push(`Payment Ref: ${cleanRef}`);
      }
      if (netPayable !== standardProRated) {
        noteParts.push(
          `Custom Tariff (Standard: Rs.${standardProRated.toLocaleString('en-IN')})`
        );
      }
      if (cleanRemarks) {
        noteParts.push(`Note: ${cleanRemarks}`);
      }
      const billNotes = noteParts.join(' • ').slice(0, 600);

      const updatedSub = await tx.namePlateSubscription.update({
        where: { id: sub.id },
        data: {
          expiryDate: newExpiryDate,
          amountPaid: sub.amountPaid + netPayable,
          status: 'RENEWED_TODAY',
          lastRenewedAt: new Date(),
        },
      });

      const renewal = await tx.subscriptionRenewal.create({
        data: {
          id: `RNW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          subscriptionId: sub.id,
          locationId: sub.locationId,
          durationMonths: input.durationMonths,
          listAmount: subtotal,
          discountAmount,
          amountPaid: netPayable,
          paymentMethod: input.paymentMethod,
          paymentReference: cleanRef || null,
          paymentDate: input.paymentDate,
          notes: cleanRemarks || null,
          previousExpiryDate: sub.expiryDate,
          newExpiryDate,
          renewedByUserId: user.uid,
          renewedByStaff: user.displayName,
        },
      });

      // Automatically generate official sequential Bill cum Receipt with verified payment details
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
            itemName: `Pet Name Plate Renewal — ${durationLabel} (Valid till ${newExpiryDate})`,
            itemCategory: 'NAME_PLATE',
            quantity: 1,
            unitPrice: subtotal,
          },
        ],
        subtotal,
        discountAmount,
        totalAmount: netPayable,
        paymentMethod: input.paymentMethod,
        billDate: input.paymentDate,
        issuedByUserId: user.uid,
        issuedByStaff: user.displayName,
        notes: billNotes,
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

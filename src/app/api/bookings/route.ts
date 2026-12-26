import { NextRequest } from 'next/server';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '@/lib/server/prisma';
import { ALL_ROLES, requireAuth, resolveScopedLocationId } from '@/lib/server/auth';
import { isAdminRole, type ServiceType } from '@/lib/types';
import {
  HttpError,
  addYearsIsoDate,
  assertSameOrigin,
  enforceRateLimit,
  getTodayIsoDate,
  handleApiError,
  jsonNoStore,
  parseJsonBody,
  serializeSubscription,
} from '@/lib/server/security';
import { createBookingSchema } from '@/lib/server/validators';
import { serializeBooking } from '@/lib/server/serializers';
import {
  createBillInTransaction,
  serializeBill,
  type CreateBillLineItemInput,
} from '@/lib/server/billing';

function makeId(prefix: string, bytes = 4): string {
  return `${prefix}-${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;
}

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'bookings:get', 120, 60_000);
    const user = await requireAuth(request);

    const requestedLoc = request.nextUrl.searchParams.get('locationId');
    const scopedLocId = resolveScopedLocationId(user, requestedLoc);

    const bookings = await prisma.customerBooking.findMany({
      where: scopedLocId === 'ALL' ? {} : { locationId: scopedLocId },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    return jsonNoStore({ bookings: bookings.map(serializeBooking) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'bookings:post', 60, 60_000);
    const user = await requireAuth(request, { roles: ALL_ROLES });

    const input = await parseJsonBody(request, createBookingSchema);

    // Non-admins can ONLY create bookings for their assigned branch
    const targetLocationId = isAdminRole(user.role)
      ? input.locationId
      : user.assignedLocationId!;

    const result = await prisma.$transaction(async (tx) => {
      const location = await tx.location.findUnique({
        where: { id: targetLocationId },
      });

      if (!location) {
        throw new HttpError(404, 'Selected branch location does not exist.', 'LOCATION_NOT_FOUND');
      }

      const supportedServices = (
        Array.isArray(location.supportedServices) ? location.supportedServices : ['BURIAL']
      ) as ServiceType[];

      if (!supportedServices.includes(input.serviceType)) {
        throw new HttpError(
          400,
          `${location.name} does not offer ${input.serviceType.toLowerCase()} services.`,
          'UNSUPPORTED_SERVICE_TYPE'
        );
      }

      // Authoritative Server-Side Pricing & Line-Item Snapshot
      let totalAmount = 0;
      let subtotal = 0;
      let discountAmount = 0;
      let hasNamePlate = false;
      let resolvedServiceIds: string[] = [];
      let resolvedComboId: string | null = null;
      let resolvedComboName: string | null = null;
      let namePlatePrice = 5000;
      const billLineItems: CreateBillLineItemInput[] = [];

      const activeNamePlateService = await tx.serviceItem.findFirst({
        where: { category: 'NAME_PLATE', active: true },
        orderBy: { createdAt: 'asc' },
      });
      if (activeNamePlateService) {
        namePlatePrice = activeNamePlateService.price;
      }

      if (input.selectionType === 'COMBO') {
        const combo = await tx.comboPackage.findUnique({
          where: { id: input.selectedComboPackageId! },
        });
        if (!combo || !combo.active) {
          throw new HttpError(400, 'Selected combo package is unavailable.', 'INVALID_COMBO');
        }
        if (
          (input.serviceType === 'BURIAL' && combo.category === 'CREMATION') ||
          (input.serviceType === 'CREMATION' && combo.category === 'BURIAL')
        ) {
          throw new HttpError(
            400,
            'Selected combo package does not match the chosen service type.',
            'COMBO_SERVICE_MISMATCH'
          );
        }

        resolvedComboId = combo.id;
        resolvedComboName = combo.packageName;
        resolvedServiceIds = Array.isArray(combo.bundledServiceIds)
          ? combo.bundledServiceIds.map(String)
          : [];
        hasNamePlate = combo.includesNamePlate;
        totalAmount = combo.comboPrice;

        const bundledServices = resolvedServiceIds.length
          ? await tx.serviceItem.findMany({ where: { id: { in: resolvedServiceIds } } })
          : [];

        if (bundledServices.length > 0) {
          for (const srv of bundledServices) {
            billLineItems.push({
              serviceId: srv.id,
              itemName: srv.name,
              itemCategory: srv.category,
              quantity: 1,
              unitPrice: srv.price,
            });
            subtotal += srv.price;
          }
          discountAmount = Math.max(0, subtotal - totalAmount);
        } else {
          subtotal = combo.totalOriginalPrice || combo.comboPrice;
          discountAmount = Math.max(0, subtotal - totalAmount);
          billLineItems.push({
            serviceId: combo.id,
            itemName: combo.packageName,
            itemCategory: input.serviceType,
            quantity: 1,
            unitPrice: subtotal,
          });
        }
      } else {
        const uniqueIds = Array.from(new Set(input.selectedServiceIds || []));
        const dbServices = await tx.serviceItem.findMany({
          where: { id: { in: uniqueIds }, active: true },
        });

        if (dbServices.length !== uniqueIds.length) {
          throw new HttpError(
            400,
            'One or more selected services are invalid or inactive.',
            'INVALID_SERVICES'
          );
        }

        for (const srv of dbServices) {
          if (input.serviceType === 'BURIAL' && srv.category === 'CREMATION') {
            throw new HttpError(
              400,
              'Cremation service cannot be added to a burial booking.',
              'SERVICE_MISMATCH'
            );
          }
          if (
            input.serviceType === 'CREMATION' &&
            (srv.category === 'BURIAL' || srv.category === 'MAINTENANCE')
          ) {
            throw new HttpError(
              400,
              'Burial/grave maintenance service cannot be added to a cremation booking.',
              'SERVICE_MISMATCH'
            );
          }
          totalAmount += srv.price;
          subtotal += srv.price;
          billLineItems.push({
            serviceId: srv.id,
            itemName: srv.name,
            itemCategory: srv.category,
            quantity: 1,
            unitPrice: srv.price,
          });
          if (srv.category === 'NAME_PLATE' || srv.id === 'SRV-102') {
            hasNamePlate = true;
            namePlatePrice = srv.price;
          }
        }
        resolvedServiceIds = dbServices.map((s) => s.id);
      }

      // Normalize plot identifiers (Plot Map / physical plot structure is disabled for now)
      let plotSector = 'Crematorium Facility';
      const plotRow: string | null = null;
      let plotNumber = 'CREMATION-URN';
      const burialPlotKey: string | null = null;

      if (input.serviceType === 'BURIAL') {
        plotSector = 'General Grounds';
        plotNumber = 'NO-PLOT';
      }

      const todayStr = getTodayIsoDate();
      const effectiveBillDate = input.paymentDate || todayStr;
      const bookingId = makeId('BKG', 4);
      const normalizedWhatsapp = (input.whatsappNumber || input.customerPhone).trim();

      const cleanPaymentRef = (input.paymentReference || '').trim();
      const baseNotes =
        input.notes?.trim() ||
        (input.serviceType === 'CREMATION'
          ? `Cremation Ceremony • ${input.cremationDisposition || 'Ceramic Keepsake Urn'} • ${
              input.cremationWitness ? 'Family Attending Viewing Room' : 'Direct Incineration'
            }`
          : '');
      const noteParts: string[] = [];
      if (cleanPaymentRef) {
        noteParts.push(`Payment Ref: ${cleanPaymentRef}`);
      }
      if (baseNotes) {
        noteParts.push(baseNotes);
      }
      const notes = noteParts.length > 0 ? noteParts.join(' • ').slice(0, 600) : null;

      let subId: string | undefined;
      let tagSerial: string | undefined;
      let qrCodeUrl: string | undefined;
      let expiryDate: string | undefined;

      if (hasNamePlate) {
        subId = makeId('SUB', 4);
        tagSerial = `NPT-${crypto.randomInt(10000, 99999)}`;
        expiryDate = addYearsIsoDate(effectiveBillDate, 1);

        const qrPayload = JSON.stringify({
          tagSerial,
          petName: input.petName,
          customerName: input.customerName,
          serviceType: input.serviceType,
          plot:
            input.serviceType === 'BURIAL' && plotNumber !== 'NO-PLOT'
              ? plotNumber
              : `Memorial Name Plate (${location.name})`,
          expiryDate,
          status: 'ACTIVE',
          location: location.name,
        });

        qrCodeUrl = await QRCode.toDataURL(qrPayload, {
          width: 200,
          margin: 1,
        });
      }

      // 1. Allocate Official Sequential Bill cum Receipt first so receiptNo === billNumber
      const createdBill = await createBillInTransaction(tx, {
        sourceType: 'BOOKING',
        location: {
          id: location.id,
          name: location.name,
          code: location.code,
          address: location.address,
          phone: location.phone,
        },
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        whatsappNumber: normalizedWhatsapp,
        customerAddress: input.address,
        petName: input.petName,
        petType: input.petType,
        petBreed: input.petBreed || null,
        serviceType: input.serviceType,
        tagSerial: tagSerial ?? null,
        qrCodeUrl: qrCodeUrl ?? null,
        comboPackageName: resolvedComboName,
        lineItems: billLineItems,
        subtotal,
        discountAmount,
        totalAmount,
        paymentMethod: input.paymentMethod,
        billDate: effectiveBillDate,
        issuedByUserId: user.uid,
        issuedByStaff: user.displayName,
        notes,
      });

      const createdBooking = await tx.customerBooking.create({
        data: {
          id: bookingId,
          receiptNo: createdBill.billNumber,
          locationId: location.id,
          locationName: location.name,
          serviceType: input.serviceType,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          whatsappNumber: normalizedWhatsapp,
          address: input.address,
          petName: input.petName,
          petType: input.petType,
          petBreed: input.petBreed || null,
          petAge: input.petAge || null,
          plotSector,
          plotRow,
          plotNumber,
          burialPlotKey,
          selectedServiceIds: resolvedServiceIds,
          selectedComboPackageId: resolvedComboId,
          totalAmount,
          paymentMethod: input.paymentMethod,
          paymentStatus: 'PAID',
          bookingDate: effectiveBillDate,
          hasNamePlate,
          createdByUserId: user.uid,
          createdByStaff: user.displayName,
          notes,
        },
      });

      let createdSubscription = null;

      if (hasNamePlate && subId && tagSerial && expiryDate) {
        createdSubscription = await tx.namePlateSubscription.create({
          data: {
            id: subId,
            bookingId: createdBooking.id,
            locationId: location.id,
            locationName: location.name,
            tagSerial,
            qrCodeUrl: qrCodeUrl ?? null,
            petName: input.petName,
            customerName: input.customerName,
            customerPhone: input.customerPhone,
            whatsappNumber: normalizedWhatsapp,
            plotSector,
            plotNumber,
            amountPaid: namePlatePrice,
            allotmentDate: effectiveBillDate,
            expiryDate,
            status: 'ALLOTTED_TODAY',
          },
        });
      }

      // Link Bill back to booking & subscription IDs
      const linkedBill = await tx.bill.update({
        where: { id: createdBill.id },
        data: {
          bookingId: createdBooking.id,
          subscriptionId: createdSubscription?.id ?? null,
        },
        include: {
          lineItems: { orderBy: { sortOrder: 'asc' } },
        },
      });

      // If this booking originated from a Voice AI / SEO Lead, mark Lead as BOOKED atomically
      if (input.leadId) {
        const targetLead = await tx.lead.findUnique({ where: { id: input.leadId } });
        if (targetLead && targetLead.locationId === location.id) {
          await tx.lead.update({
            where: { id: targetLead.id },
            data: {
              status: 'BOOKED',
              convertedBookingId: createdBooking.id,
              customerName: input.customerName,
              petName: input.petName,
              petType: input.petType,
              serviceInterest: input.serviceType,
            },
          });
        }
      }

      return { createdBooking, createdSubscription, linkedBill };
    });

    return jsonNoStore(
      {
        booking: serializeBooking(result.createdBooking),
        subscription: result.createdSubscription
          ? serializeSubscription(result.createdSubscription)
          : undefined,
        bill: serializeBill(result.linkedBill),
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}

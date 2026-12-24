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

      // Authoritative Server-Side Pricing Calculation (prevents client price tampering!)
      let totalAmount = 0;
      let hasNamePlate = false;
      let resolvedServiceIds: string[] = [];
      let resolvedComboId: string | null = null;
      let namePlatePrice = 5000;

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
        totalAmount = combo.comboPrice;
        hasNamePlate = combo.includesNamePlate;
        resolvedComboId = combo.id;
        resolvedServiceIds = Array.isArray(combo.bundledServiceIds)
          ? combo.bundledServiceIds.map(String)
          : [];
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
            throw new HttpError(400, 'Cremation service cannot be added to a burial booking.', 'SERVICE_MISMATCH');
          }
          if (
            input.serviceType === 'CREMATION' &&
            (srv.category === 'BURIAL' || srv.category === 'MAINTENANCE')
          ) {
            throw new HttpError(400, 'Burial/grave maintenance service cannot be added to a cremation booking.', 'SERVICE_MISMATCH');
          }
          totalAmount += srv.price;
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

        // [DISABLED FOR NOW: Physical grave plot seat allotment & occupancy tracking]
        /*
        if (location.totalPlots > 0 && location.occupiedPlots >= location.totalPlots) {
          throw new HttpError(
            409,
            `${location.name} has no available burial plots remaining.`,
            'NO_PLOTS_AVAILABLE'
          );
        }

        const cleanRow = (input.plotRow || 'A1').replace(/^Row\s+/i, '').trim().toUpperCase();
        const paddedSeat = (input.plotSeat || '01').padStart(2, '0');
        plotSector = input.plotSector || 'Sector A';
        plotRow = `Row ${cleanRow}`;
        plotNumber = `${cleanRow}-${paddedSeat}`;
        burialPlotKey = `${location.id}::${plotSector}::${plotNumber}`;

        // Update branch plot counters atomically
        const nextOccupied = location.occupiedPlots + 1;
        await tx.location.update({
          where: { id: location.id },
          data: {
            occupiedPlots: nextOccupied,
            availablePlots: Math.max(0, location.totalPlots - nextOccupied),
          },
        });
        */
      }

      const todayStr = getTodayIsoDate();
      const bookingId = makeId('BKG', 4);
      const receiptNo = `REC-${new Date().getUTCFullYear()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
      const normalizedWhatsapp = (input.whatsappNumber || input.customerPhone).trim();

      const notes =
        input.notes ||
        (input.serviceType === 'CREMATION'
          ? `Cremation Ceremony • ${input.cremationDisposition || 'Ceramic Keepsake Urn'} • ${
              input.cremationWitness ? 'Family Attending Viewing Room' : 'Direct Incineration'
            }`
          : null);

      const createdBooking = await tx.customerBooking.create({
        data: {
          id: bookingId,
          receiptNo,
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
          bookingDate: todayStr,
          hasNamePlate,
          createdByUserId: user.uid,
          createdByStaff: user.displayName,
          notes,
        },
      });

      let createdSubscription = null;

      if (hasNamePlate) {
        const subId = makeId('SUB', 4);
        const tagSerial = `NPT-${crypto.randomInt(10000, 99999)}`;
        const expiryDate = addYearsIsoDate(todayStr, 1);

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

        const qrCodeUrl = await QRCode.toDataURL(qrPayload, {
          width: 200,
          margin: 1,
        });

        createdSubscription = await tx.namePlateSubscription.create({
          data: {
            id: subId,
            bookingId: createdBooking.id,
            locationId: location.id,
            locationName: location.name,
            tagSerial,
            qrCodeUrl,
            petName: input.petName,
            customerName: input.customerName,
            customerPhone: input.customerPhone,
            whatsappNumber: normalizedWhatsapp,
            plotSector,
            plotNumber,
            amountPaid: namePlatePrice,
            allotmentDate: todayStr,
            expiryDate,
            status: 'ALLOTTED_TODAY',
          },
        });
      }

      return { createdBooking, createdSubscription };
    });

    return jsonNoStore(
      {
        booking: serializeBooking(result.createdBooking),
        subscription: result.createdSubscription
          ? serializeSubscription(result.createdSubscription)
          : undefined,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}

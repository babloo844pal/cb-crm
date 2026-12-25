import { NextRequest } from 'next/server';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole, type ServiceType, type SubscriptionStatus } from '@/lib/types';
import {
  HttpError,
  assertSameOrigin,
  computeDaysUntilExpiry,
  enforceRateLimit,
  handleApiError,
  jsonNoStore,
} from '@/lib/server/security';
import { createBillInTransaction } from '@/lib/server/billing';
import {
  parseAndValidateImportWorkbook,
  type ImportCatalogCombo,
  type ImportCatalogLocation,
  type ImportCatalogService,
} from '@/lib/server/excelImport';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function makeId(prefix: string, bytes = 4): string {
  return `${prefix}-${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;
}

function generateUniqueTagSerial(usedTags: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = `NPT-${crypto.randomInt(10000, 99999)}`;
    if (!usedTags.has(candidate)) {
      usedTags.add(candidate);
      return candidate;
    }
  }
  const fallback = `NPT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  usedTags.add(fallback);
  return fallback;
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, 'import:bookings', 20, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });

    const formData = await request.formData();
    const uploaded = formData.get('file');
    const modeRaw = String(formData.get('mode') || 'preview').toLowerCase();
    const mode: 'preview' | 'commit' = modeRaw === 'commit' ? 'commit' : 'preview';
    const allowPartialRaw = String(formData.get('skipErrors') || 'false').toLowerCase();
    const skipErrors = allowPartialRaw === 'true';

    if (!(uploaded instanceof File)) {
      throw new HttpError(400, 'Please upload a valid .xlsx Excel file.', 'FILE_REQUIRED');
    }

    const fileName = uploaded.name || 'upload.xlsx';
    if (!fileName.toLowerCase().endsWith('.xlsx')) {
      throw new HttpError(
        400,
        'Only modern Excel (.xlsx) files are supported. Please use the Sample Excel Template.',
        'INVALID_FILE_TYPE'
      );
    }

    if (uploaded.size <= 0 || uploaded.size > MAX_UPLOAD_BYTES) {
      throw new HttpError(
        400,
        'File size must be between 1 byte and 5 MB.',
        'INVALID_FILE_SIZE'
      );
    }

    const buffer = Buffer.from(await uploaded.arrayBuffer());
    // Verify ZIP/XLSX magic signature ("PK")
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new HttpError(
        400,
        'Uploaded file is not a valid .xlsx Excel workbook.',
        'CORRUPT_XLSX'
      );
    }

    const restrictedLocationId = isAdminRole(user.role)
      ? null
      : user.assignedLocationId!;

    const [locationsRaw, servicesRaw, combosRaw, existingBookings, existingTagsRaw] =
      await Promise.all([
        prisma.location.findMany({ orderBy: { createdAt: 'asc' } }),
        prisma.serviceItem.findMany({ orderBy: { createdAt: 'asc' } }),
        prisma.comboPackage.findMany({ orderBy: { createdAt: 'asc' } }),
        prisma.customerBooking.findMany({
          where: restrictedLocationId ? { locationId: restrictedLocationId } : {},
          select: {
            receiptNo: true,
            locationId: true,
            bookingDate: true,
            customerPhone: true,
            petName: true,
            notes: true,
          },
        }),
        prisma.namePlateSubscription.findMany({
          select: { tagSerial: true },
        }),
      ]);

    const locations: ImportCatalogLocation[] = locationsRaw.map((loc) => ({
      id: loc.id,
      name: loc.name,
      code: loc.code,
      address: loc.address,
      phone: loc.phone,
      supportedServices: (Array.isArray(loc.supportedServices)
        ? loc.supportedServices.filter(
            (s): s is ServiceType => s === 'BURIAL' || s === 'CREMATION'
          )
        : ['BURIAL']) as ServiceType[],
    }));

    const services: ImportCatalogService[] = servicesRaw.map((s) => ({
      id: s.id,
      name: s.name,
      price: s.price,
      category: s.category,
      active: s.active,
    }));

    const combos: ImportCatalogCombo[] = combosRaw.map((c) => ({
      id: c.id,
      packageName: c.packageName,
      bundledServiceIds: Array.isArray(c.bundledServiceIds)
        ? c.bundledServiceIds.map(String)
        : [],
      totalOriginalPrice: c.totalOriginalPrice,
      comboPrice: c.comboPrice,
      includesNamePlate: c.includesNamePlate,
      category: c.category,
      active: c.active,
    }));

    const existingTagSerials = new Set(
      existingTagsRaw.map((t) => t.tagSerial.toUpperCase())
    );

    let parsed;
    try {
      parsed = await parseAndValidateImportWorkbook({
        buffer,
        locations,
        services,
        combos,
        existingBookings,
        existingTagSerials,
        restrictedLocationId,
      });
    } catch (parseErr) {
      throw new HttpError(
        400,
        parseErr instanceof Error
          ? parseErr.message
          : 'Failed to read the uploaded Excel workbook.',
        'EXCEL_PARSE_ERROR'
      );
    }

    if (parsed.summary.totalRows === 0) {
      throw new HttpError(
        400,
        'No data rows found in the uploaded sheet. Please add customer records below the header row (sample rows starting with [EXAMPLE] are automatically ignored).',
        'EMPTY_SHEET'
      );
    }

    if (mode === 'preview') {
      return jsonNoStore({
        mode: 'preview',
        fileName,
        summary: parsed.summary,
        rows: parsed.validatedRows.map((r) => r.preview),
      });
    }

    // -----------------------------------------------------------------------
    // Commit Mode: Persist all valid rows atomically into Bookings, Bills & Subscriptions
    // -----------------------------------------------------------------------
    if (parsed.summary.errorRows > 0 && !skipErrors) {
      throw new HttpError(
        400,
        `Found ${parsed.summary.errorRows} row(s) with errors. Please fix them in Excel or enable "Skip rows with errors and sync valid rows only".`,
        'VALIDATION_ERRORS_PRESENT'
      );
    }

    const validRowsToCommit = parsed.validatedRows.filter(
      (r) => r.preview.status === 'VALID'
    );
    const skippedRows = parsed.validatedRows
      .filter((r) => r.preview.status !== 'VALID')
      .map((r) => r.preview);

    if (validRowsToCommit.length === 0) {
      throw new HttpError(
        400,
        'There are no valid new rows to sync (all rows were either duplicates or had errors).',
        'NO_VALID_ROWS'
      );
    }

    const locMap = new Map(locations.map((l) => [l.id, l]));

    // Pre-generate tag serials and QR codes outside the DB transaction to keep transaction fast
    const preparedRows = await Promise.all(
      validRowsToCommit.map(async (row) => {
        const loc = locMap.get(row.preview.locationId)!;
        let tagSerial: string | undefined;
        let qrCodeUrl: string | undefined;

        if (row.preview.hasNamePlate) {
          tagSerial = row.preview.existingTagSerial
            ? row.preview.existingTagSerial.toUpperCase()
            : generateUniqueTagSerial(existingTagSerials);
          existingTagSerials.add(tagSerial);

          const qrPayload = JSON.stringify({
            tagSerial,
            petName: row.preview.petName,
            customerName: row.preview.customerName,
            serviceType: row.preview.serviceType,
            plot: `Memorial Name Plate (${loc.name})`,
            expiryDate: row.preview.namePlateExpiryDate,
            status: 'ACTIVE',
            location: loc.name,
          });

          qrCodeUrl = await QRCode.toDataURL(qrPayload, {
            width: 200,
            margin: 1,
          });
        }

        return { row, loc, tagSerial, qrCodeUrl };
      })
    );

    const importedRecords: {
      rowNumber: number;
      billNumber: string;
      customerName: string;
      petName: string;
      bookingDate: string;
      totalAmount: number;
      tagSerial?: string;
      expiryDate?: string;
    }[] = [];

    let subscriptionsCreated = 0;
    let totalAmountImported = 0;

    await prisma.$transaction(
      async (tx) => {
        for (const item of preparedRows) {
          const { row, loc, tagSerial, qrCodeUrl } = item;
          const p = row.preview;

          const historicalTimestamp = new Date(`${p.bookingDate}T09:00:00.000Z`);
          const plotSector =
            p.serviceType === 'BURIAL' ? 'General Grounds' : 'Crematorium Facility';
          const plotNumber =
            p.serviceType === 'BURIAL' ? 'NO-PLOT' : 'CREMATION-URN';

          const noteParts: string[] = ['Historical Excel Import'];
          if (p.oldReceiptRef) noteParts.push(`Old Ref: ${p.oldReceiptRef}`);
          if (p.notes) noteParts.push(p.notes);
          const combinedNotes = noteParts.join(' • ').slice(0, 600);

          const createdBill = await createBillInTransaction(tx, {
            sourceType: 'BOOKING',
            location: {
              id: loc.id,
              name: loc.name,
              code: loc.code,
              address: loc.address,
              phone: loc.phone,
            },
            customerName: p.customerName,
            customerPhone: p.customerPhone,
            whatsappNumber: p.customerPhone,
            customerAddress: p.address,
            petName: p.petName,
            petType: p.petType,
            serviceType: p.serviceType,
            tagSerial: tagSerial ?? null,
            qrCodeUrl: qrCodeUrl ?? null,
            comboPackageName: row.resolvedComboName,
            lineItems: row.lineItems,
            subtotal: row.subtotal,
            discountAmount: row.discountAmount,
            totalAmount: p.totalAmount,
            paymentMethod: p.paymentMethod,
            billDate: p.bookingDate,
            issuedAt: historicalTimestamp,
            issuedByUserId: user.uid,
            issuedByStaff: user.displayName,
            notes: combinedNotes,
          });

          const bookingId = makeId('BKG', 4);
          const createdBooking = await tx.customerBooking.create({
            data: {
              id: bookingId,
              receiptNo: createdBill.billNumber,
              locationId: loc.id,
              locationName: loc.name,
              serviceType: p.serviceType,
              customerName: p.customerName,
              customerPhone: p.customerPhone,
              whatsappNumber: p.customerPhone,
              address: p.address,
              petName: p.petName,
              petType: p.petType,
              plotSector,
              plotRow: null,
              plotNumber,
              burialPlotKey: null,
              selectedServiceIds: row.resolvedServiceIds,
              selectedComboPackageId: row.resolvedComboId,
              totalAmount: p.totalAmount,
              paymentMethod: p.paymentMethod,
              paymentStatus: 'PAID',
              bookingDate: p.bookingDate,
              hasNamePlate: p.hasNamePlate,
              createdByUserId: user.uid,
              createdByStaff: user.displayName,
              notes: combinedNotes,
              createdAt: historicalTimestamp,
            },
          });

          let subscriptionId: string | null = null;

          if (p.hasNamePlate && tagSerial && p.namePlateExpiryDate) {
            const daysLeft = computeDaysUntilExpiry(p.namePlateExpiryDate);
            const initialStatus: SubscriptionStatus =
              daysLeft < 0 ? 'EXPIRED' : daysLeft <= 30 ? 'EXPIRING_SOON' : 'ACTIVE';

            const subId = makeId('SUB', 4);
            await tx.namePlateSubscription.create({
              data: {
                id: subId,
                bookingId: createdBooking.id,
                locationId: loc.id,
                locationName: loc.name,
                tagSerial,
                qrCodeUrl: qrCodeUrl ?? null,
                petName: p.petName,
                customerName: p.customerName,
                customerPhone: p.customerPhone,
                whatsappNumber: p.customerPhone,
                plotSector,
                plotNumber,
                amountPaid: Math.min(row.namePlatePrice, p.totalAmount) || row.namePlatePrice,
                allotmentDate: p.bookingDate,
                expiryDate: p.namePlateExpiryDate,
                status: initialStatus,
                createdAt: historicalTimestamp,
              },
            });
            subscriptionId = subId;
            subscriptionsCreated++;
          }

          await tx.bill.update({
            where: { id: createdBill.id },
            data: {
              bookingId: createdBooking.id,
              subscriptionId,
            },
          });

          totalAmountImported += p.totalAmount;
          importedRecords.push({
            rowNumber: p.rowNumber,
            billNumber: createdBill.billNumber,
            customerName: p.customerName,
            petName: p.petName,
            bookingDate: p.bookingDate,
            totalAmount: p.totalAmount,
            tagSerial,
            expiryDate: p.namePlateExpiryDate,
          });
        }
      },
      { timeout: 60_000, maxWait: 10_000 }
    );

    return jsonNoStore(
      {
        mode: 'commit',
        fileName,
        summary: {
          totalRows: parsed.summary.totalRows,
          importedCount: importedRecords.length,
          subscriptionsCreated,
          billsGenerated: importedRecords.length,
          duplicatesSkipped: parsed.summary.duplicateRows,
          errorsSkipped: parsed.summary.errorRows,
          totalAmountImported,
        },
        importedRecords,
        skippedRows,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}

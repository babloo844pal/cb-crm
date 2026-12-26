import PDFDocument from 'pdfkit';
import type { BillRecord, PublicBillRecord } from '../types';

function formatInr(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-IN')}`;
}

function formatPaymentLabel(method: BillRecord['paymentMethod']): string {
  switch (method) {
    case 'CASH':
      return 'Cash / Counter';
    case 'QR_CODE':
      return 'UPI / QR Scan';
    case 'WHATSAPP_PAY_LINK':
      return 'WhatsApp Pay Link';
    case 'ONLINE_UPI':
      return 'Online Bank UPI';
    default:
      return method;
  }
}

export async function generateBillPdfBuffer(
  bill: BillRecord | PublicBillRecord
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
      info: {
        Title: `Bill cum Receipt ${bill.billNumber}`,
        Author: 'Peaceful Paws Memorial Services',
        Subject: `Payment Receipt for ${bill.petName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 84; // 595.28 - 84 = 511.28
    const left = 42;
    let y = 40;

    // Outer Document Frame
    doc
      .roundedRect(left - 8, y - 8, pageWidth + 16, doc.page.height - 64, 8)
      .lineWidth(1)
      .strokeColor('#CBD5E1')
      .stroke();

    // Header Band
    doc
      .rect(left - 8, y - 8, pageWidth + 16, 78)
      .fill('#1E293B');

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text('PEACEFUL PAWS MEMORIAL SERVICES', left + 6, y + 6, { width: 330 });

    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(9.5)
      .text(bill.locationName, left + 6, y + 28, { width: 330 })
      .text(bill.locationAddress, left + 6, y + 41, { width: 330 })
      .text(`Phone: ${bill.locationPhone}`, left + 6, y + 54, { width: 330 });

    // Right Badge: BILL CUM RECEIPT
    doc
      .roundedRect(left + pageWidth - 156, y + 8, 150, 48, 6)
      .fill(bill.status === 'CANCELLED' ? '#DC2626' : '#2563EB');

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(
        bill.status === 'CANCELLED' ? 'CANCELLED BILL' : 'BILL CUM RECEIPT',
        left + pageWidth - 156,
        y + 18,
        { width: 150, align: 'center' }
      );

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        bill.status === 'CANCELLED' ? 'VOID / REVERSED' : 'ORIGINAL • PAID',
        left + pageWidth - 156,
        y + 34,
        { width: 150, align: 'center' }
      );

    y += 84;

    // Metadata Strip
    doc
      .roundedRect(left, y, pageWidth, 46, 5)
      .fillAndStroke('#F8FAFC', '#E2E8F0');

    const issuedDateFormatted = new Date(bill.issuedAt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const colW = pageWidth / 3;
    doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7.5);
    doc.text('BILL / RECEIPT NO.', left + 10, y + 8);
    doc.text('DATE & FINANCIAL YEAR', left + colW + 10, y + 8);
    doc.text('PAYMENT MODE & STATUS', left + colW * 2 + 10, y + 8);

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10);
    doc.text(bill.billNumber, left + 10, y + 20);
    doc.fontSize(9).text(`${issuedDateFormatted}`, left + colW + 10, y + 20);
    doc.text(
      `${formatPaymentLabel(bill.paymentMethod)} (${bill.status})`,
      left + colW * 2 + 10,
      y + 20
    );

    doc.fillColor('#475569').font('Helvetica').fontSize(8);
    doc.text(`Branch Code: ${bill.locationCode}`, left + 10, y + 33);
    doc.text(bill.financialYear, left + colW + 10, y + 33);
    doc.text(
      bill.sourceType === 'RENEWAL' ? 'Name Plate Annual Renewal' : 'Customer Service Booking',
      left + colW * 2 + 10,
      y + 33
    );

    y += 60;

    // Customer & Pet Memorial Side-by-Side Boxes
    const halfW = (pageWidth - 12) / 2;
    doc.roundedRect(left, y, halfW, 96, 5).fillAndStroke('#FFFFFF', '#E2E8F0');
    doc.roundedRect(left + halfW + 12, y, halfW, 96, 5).fillAndStroke('#FFFFFF', '#E2E8F0');

    doc.fillColor('#2563EB').font('Helvetica-Bold').fontSize(8.5);
    doc.text('RECEIVED WITH THANKS FROM', left + 10, y + 10);
    doc.text('PET MEMORIAL DETAILS', left + halfW + 22, y + 10);

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10.5);
    doc.text(bill.customerName, left + 10, y + 25, { width: halfW - 20 });
    doc.text(`${bill.petName} (${bill.petType})`, left + halfW + 22, y + 25, {
      width: halfW - 20,
    });

    doc.fillColor('#334155').font('Helvetica').fontSize(9);
    doc.text(`Mobile: ${bill.customerPhone}`, left + 10, y + 41, { width: halfW - 20 });
    doc.text(`Address: ${bill.customerAddress}`, left + 10, y + 55, {
      width: halfW - 20,
      height: 36,
      ellipsis: true,
    });

    const serviceLabel =
      bill.sourceType === 'RENEWAL'
        ? 'Annual Name Plate Renewal'
        : bill.serviceType === 'CREMATION'
        ? 'Private Cremation Service'
        : 'Burial & Memorial Service';

    doc.text(`Service: ${serviceLabel}`, left + halfW + 22, y + 41, { width: halfW - 20 });
    if (bill.petBreed) {
      doc.text(`Breed: ${bill.petBreed}`, left + halfW + 22, y + 55, { width: halfW - 20 });
    }
    if (bill.tagSerial) {
      doc
        .fillColor('#2563EB')
        .font('Helvetica-Bold')
        .text(`Name Plate Tag: #${bill.tagSerial}`, left + halfW + 22, y + 70, {
          width: halfW - 20,
        });
    }

    y += 112;

    // Itemized Services Table Header
    doc.rect(left, y, pageWidth, 24).fill('#F1F5F9');
    doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8.5);
    doc.text('#', left + 8, y + 8, { width: 24 });
    doc.text('SERVICE / PACKAGE DESCRIPTION', left + 34, y + 8, { width: 270 });
    doc.text('QTY', left + 310, y + 8, { width: 35, align: 'center' });
    doc.text('RATE', left + 350, y + 8, { width: 70, align: 'right' });
    doc.text('AMOUNT', left + 425, y + 8, { width: 78, align: 'right' });
    y += 24;

    // Table Rows
    bill.lineItems.forEach((item, index) => {
      const rowH = 26;
      if (index % 2 === 1) {
        doc.rect(left, y, pageWidth, rowH).fill('#F8FAFC');
      }
      doc
        .moveTo(left, y + rowH)
        .lineTo(left + pageWidth, y + rowH)
        .lineWidth(0.5)
        .strokeColor('#E2E8F0')
        .stroke();

      doc.fillColor('#0F172A').font('Helvetica').fontSize(9.5);
      doc.text(String(index + 1), left + 8, y + 8, { width: 24 });
      doc.font('Helvetica-Bold').text(item.itemName, left + 34, y + 8, {
        width: 270,
        ellipsis: true,
      });
      doc.font('Helvetica').text(String(item.quantity), left + 310, y + 8, {
        width: 35,
        align: 'center',
      });
      doc.text(formatInr(item.unitPrice), left + 350, y + 8, { width: 70, align: 'right' });
      doc.font('Helvetica-Bold').text(formatInr(item.lineTotal), left + 425, y + 8, {
        width: 78,
        align: 'right',
      });

      y += rowH;
    });

    y += 12;

    // Totals Box (Right aligned)
    const totalsX = left + pageWidth - 230;
    doc.roundedRect(totalsX, y, 230, bill.discountAmount > 0 ? 78 : 58, 5).fillAndStroke(
      '#F8FAFC',
      '#CBD5E1'
    );

    let ty = y + 10;
    doc.fillColor('#475569').font('Helvetica').fontSize(9);
    doc.text('Subtotal', totalsX + 12, ty, { width: 110 });
    doc.fillColor('#0F172A').font('Helvetica-Bold').text(formatInr(bill.subtotal), totalsX + 122, ty, {
      width: 96,
      align: 'right',
    });
    ty += 18;

    if (bill.discountAmount > 0) {
      doc
        .fillColor('#059669')
        .font('Helvetica')
        .text(
          bill.sourceType === 'RENEWAL' ? 'Renewal Discount' : 'Package Discount',
          totalsX + 12,
          ty,
          {
            width: 110,
          }
        );
      doc.font('Helvetica-Bold').text(`- ${formatInr(bill.discountAmount)}`, totalsX + 122, ty, {
        width: 96,
        align: 'right',
      });
      ty += 18;
    }

    doc
      .moveTo(totalsX + 10, ty - 3)
      .lineTo(totalsX + 220, ty - 3)
      .lineWidth(0.8)
      .strokeColor('#CBD5E1')
      .stroke();

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11);
    doc.text('TOTAL PAID', totalsX + 12, ty + 4, { width: 110 });
    doc.fillColor('#2563EB').text(formatInr(bill.totalAmount), totalsX + 122, ty + 4, {
      width: 96,
      align: 'right',
    });

    // Left of totals: Combo/Billing Reference & Non-GST notice
    let leftNotesY = y + 8;
    if (bill.comboPackageName) {
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8.5);
      doc.text(`Package Applied: ${bill.comboPackageName}`, left, leftNotesY, { width: 265 });
      leftNotesY += 16;
    }
    if ('notes' in bill && bill.notes) {
      doc.fillColor('#334155').font('Helvetica').fontSize(8);
      doc.text(`Ref/Details: ${bill.notes}`, left, leftNotesY, { width: 265 });
      leftNotesY += 26;
    }
    doc.fillColor('#64748B').font('Helvetica').fontSize(8.5);
    doc.text(
      'Tax Note: Exempt / Non-GST Pet Memorial Service. Full payment received against services rendered.',
      left,
      leftNotesY,
      { width: 265 }
    );

    const totalsHeight = bill.discountAmount > 0 ? 94 : 74;
    const leftHeight = leftNotesY + 26 - y;
    y += Math.max(totalsHeight, leftHeight);

    // Amount in Words Banner
    doc.roundedRect(left, y, pageWidth, 34, 5).fillAndStroke('#EFF6FF', '#BFDBFE');
    doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(8);
    doc.text('AMOUNT RECEIVED (IN WORDS)', left + 10, y + 6);
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5);
    doc.text(bill.amountInWords, left + 10, y + 18, { width: pageWidth - 20 });

    y += 50;

    // Cancellation notice if voided
    if (bill.status === 'CANCELLED') {
      doc.roundedRect(left, y, pageWidth, 34, 5).fillAndStroke('#FEF2F2', '#FECACA');
      doc.fillColor('#991B1B').font('Helvetica-Bold').fontSize(9);
      doc.text(
        `BILL CANCELLED${bill.cancelReason ? `: ${bill.cancelReason}` : ''}`,
        left + 10,
        y + 11,
        { width: pageWidth - 20 }
      );
      y += 46;
    }

    // Bottom Section: QR Code + Condolence Note + Signatory
    if (bill.qrCodeUrl && bill.qrCodeUrl.startsWith('data:image/png;base64,')) {
      try {
        const base64 = bill.qrCodeUrl.replace(/^data:image\/png;base64,/, '');
        const qrBuf = Buffer.from(base64, 'base64');
        doc.image(qrBuf, left, y, { width: 72, height: 72 });
        doc.fillColor('#1E293B').font('Helvetica-Bold').fontSize(9);
        doc.text(`In loving memory of ${bill.petName}`, left + 84, y + 10, { width: 240 });
        doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
        doc.text(
          `Name Plate Serial: ${bill.tagSerial || 'Issued'}${
            bill.sourceType === 'RENEWAL' ? ' • Renewal Receipt' : ' • Valid for 1 Year'
          }`,
          left + 84,
          y + 26,
          { width: 240 }
        );
        doc.text(
          'Thank you for allowing us to honor your beloved companion with dignity.',
          left + 84,
          y + 42,
          { width: 240 }
        );
      } catch {
        // Ignore malformed QR buffer
      }
    } else {
      doc.fillColor('#1E293B').font('Helvetica-Bold').fontSize(9.5);
      doc.text(`In loving memory of ${bill.petName}`, left, y + 10, { width: 320 });
      doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
      doc.text(
        'Thank you for allowing Peaceful Paws Memorial Services to honor your beloved companion with dignity.',
        left,
        y + 26,
        { width: 320 }
      );
    }

    // Authorized Signatory Block (Right)
    doc
      .moveTo(left + pageWidth - 150, y + 48)
      .lineTo(left + pageWidth, y + 48)
      .lineWidth(0.8)
      .strokeColor('#94A3B8')
      .stroke();
    doc.fillColor('#1E293B').font('Helvetica-Bold').fontSize(8.5);
    doc.text('Authorized Signatory', left + pageWidth - 150, y + 54, {
      width: 150,
      align: 'center',
    });
    doc.fillColor('#64748B').font('Helvetica').fontSize(7.5);
    doc.text('Peaceful Paws Memorial Services', left + pageWidth - 150, y + 66, {
      width: 150,
      align: 'center',
    });

    // Footer Line
    doc.fillColor('#94A3B8').font('Helvetica').fontSize(7.5);
    doc.text(
      'This is a computer-generated Bill cum Receipt and does not require a physical signature.',
      left,
      doc.page.height - 46,
      { width: pageWidth, align: 'center' }
    );

    doc.end();
  });
}

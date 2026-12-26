import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { HttpError, enforceRateLimit, handleApiError } from '@/lib/server/security';
import { serializePublicBill } from '@/lib/server/billing';
import { generateBillPdfBuffer } from '@/lib/server/billPdf';

const TOKEN_RE = /^[a-f0-9]{64}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    enforceRateLimit(request, 'public:bills:pdf', 30, 60_000);
    const { token } = await context.params;

    if (!TOKEN_RE.test(token)) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    const bill = await prisma.bill.findUnique({
      where: { publicToken: token },
      include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
    });

    if (!bill) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    const pdfBuffer = await generateBillPdfBuffer(serializePublicBill(bill));
    const safeFilename = `Bill-${bill.billNumber.replace(/[^A-Za-z0-9_-]/g, '-')}.pdf`;
    const download = request.nextUrl.searchParams.get('download') === '1';

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeFilename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { ALL_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole } from '@/lib/types';
import { HttpError, enforceRateLimit, handleApiError } from '@/lib/server/security';
import { serializeBill } from '@/lib/server/billing';
import { generateBillPdfBuffer } from '@/lib/server/billPdf';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    enforceRateLimit(request, 'bills:pdf', 60, 60_000);
    const user = await requireAuth(request, { roles: ALL_ROLES });
    const { id } = await context.params;

    const bill = await prisma.bill.findUnique({
      where: { id },
      include: { lineItems: { orderBy: { sortOrder: 'asc' } } },
    });

    if (!bill) {
      throw new HttpError(404, 'Bill not found.', 'NOT_FOUND');
    }

    if (!isAdminRole(user.role) && bill.locationId !== user.assignedLocationId) {
      throw new HttpError(403, 'Cannot access bills outside your assigned branch.', 'BRANCH_FORBIDDEN');
    }

    const pdfBuffer = await generateBillPdfBuffer(serializeBill(bill));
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

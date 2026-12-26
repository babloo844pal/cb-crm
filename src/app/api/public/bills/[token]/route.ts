import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { HttpError, enforceRateLimit, handleApiError } from '@/lib/server/security';
import { serializePublicBill } from '@/lib/server/billing';

const TOKEN_RE = /^[a-f0-9]{64}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    enforceRateLimit(request, 'public:bills:get', 40, 60_000);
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

    return NextResponse.json(
      { bill: serializePublicBill(bill) },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

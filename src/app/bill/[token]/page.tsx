'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Download, Printer, Loader2, AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { BillDocument } from '@/components/BillDocument';
import type { PublicBillRecord } from '@/lib/types';

function PublicBillLoading() {
  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
      <div className="flex items-center space-x-3 text-sm font-semibold text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        <span>Loading official Bill cum Receipt...</span>
      </div>
    </div>
  );
}

function PublicBillViewer() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';
  const [bill, setBill] = useState<PublicBillRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.getPublicBill(token);
        if (active) setBill(res.bill);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to locate this Bill cum Receipt.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return <PublicBillLoading />;
  }

  if (error || !bill) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-base font-bold text-slate-900">Bill Not Found</h1>
          <p className="text-xs text-slate-600">
            {error || 'This receipt link is invalid or no longer available.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-12">
      <div className="no-print sticky top-0 z-10 bg-slate-900 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div>
          <span className="text-[10px] uppercase tracking-wider text-blue-300 font-bold block">
            Peaceful Paws Memorial Services
          </span>
          <span className="text-sm font-mono font-extrabold">{bill.billNumber}</span>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`/api/public/bills/${encodeURIComponent(token)}/pdf?download=1`}
            download
            className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs flex items-center space-x-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-4 py-2 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-bold text-xs flex items-center space-x-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print A4</span>
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-8">
        <BillDocument bill={bill} />
      </div>
    </div>
  );
}

export default function PublicBillPage() {
  return (
    <Suspense fallback={<PublicBillLoading />}>
      <PublicBillViewer />
    </Suspense>
  );
}

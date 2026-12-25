'use client';

import React, { useState } from 'react';
import { Send, Download, Printer, X, CheckCircle2 } from 'lucide-react';
import type { BillRecord } from '../lib/types';
import { BillDocument } from './BillDocument';

interface BillFullScreenModalProps {
  bill: BillRecord;
  onClose: () => void;
  onLogWhatsapp?: (billId: string) => Promise<void>;
}

export const BillFullScreenModal: React.FC<BillFullScreenModalProps> = ({
  bill,
  onClose,
  onLogWhatsapp,
}) => {
  const [whatsappJustSent, setWhatsappJustSent] = useState(false);

  const handleSendWhatsApp = () => {
    const digits = bill.whatsappNumber.replace(/[^0-9]/g, '');
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || '';
    const publicBillUrl = `${origin}/bill/${bill.publicToken}`;

    const message = [
      `Dear ${bill.customerName},`,
      bill.sourceType === 'RENEWAL'
        ? `Thank you for renewing the memorial Name Plate for ${bill.petName}.`
        : `Our heartfelt condolences for ${bill.petName}.`,
      `Please find your official Bill cum Receipt (#${bill.billNumber}) for Rs. ${bill.totalAmount.toLocaleString('en-IN')} (${bill.status}):`,
      publicBillUrl,
      bill.tagSerial ? `Name Plate Tag: #${bill.tagSerial}` : '',
      `— Peaceful Paws Memorial Services (${bill.locationName})`,
    ]
      .filter(Boolean)
      .join('\n');

    const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setWhatsappJustSent(true);

    if (onLogWhatsapp) {
      void onLogWhatsapp(bill.id);
    }
    setTimeout(() => setWhatsappJustSent(false), 4000);
  };

  const pdfDownloadUrl = `/api/bills/${encodeURIComponent(bill.id)}/pdf?download=1`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full screen Bill cum Receipt ${bill.billNumber}`}
      className="bill-print-overlay fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm overflow-y-auto"
    >
      {/* Sticky Top Action Bar (Hidden when printing) */}
      <div className="no-print sticky top-0 z-10 bg-slate-900/95 border-b border-slate-700 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="text-white">
          <span className="text-[10px] font-mono uppercase tracking-wider text-blue-300 block">
            Full-Screen Bill cum Receipt
          </span>
          <span className="text-sm font-extrabold font-mono">{bill.billNumber}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSendWhatsApp}
            className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center space-x-2 transition-colors cursor-pointer shadow-sm"
          >
            {whatsappJustSent ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>WhatsApp Opened</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send on WhatsApp</span>
              </>
            )}
          </button>

          <a
            href={pdfDownloadUrl}
            download
            className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs flex items-center space-x-2 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 py-2 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-bold text-xs flex items-center space-x-2 transition-colors cursor-pointer shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Print A4</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full-screen bill"
            className="min-h-[42px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Centered Full-Screen A4 Paper Sheet */}
      <div className="p-4 sm:p-8 md:p-10">
        <BillDocument bill={bill} />
      </div>
    </div>
  );
};

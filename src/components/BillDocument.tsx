'use client';

import React from 'react';
import Image from 'next/image';
import { ShieldCheck, CheckCircle2, Ban } from 'lucide-react';
import type { BillRecord, PublicBillRecord } from '../lib/types';

interface BillDocumentProps {
  bill: BillRecord | PublicBillRecord;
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

export const BillDocument: React.FC<BillDocumentProps> = ({ bill }) => {
  const isCancelled = bill.status === 'CANCELLED';
  const issuedDateTime = new Date(bill.issuedAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const issuedByStaff = 'issuedByStaff' in bill ? bill.issuedByStaff : undefined;

  return (
    <article
      id="printable-bill-sheet"
      className="bill-paper-sheet bg-white text-slate-900 w-full max-w-[820px] mx-auto rounded-2xl border border-slate-300 shadow-2xl overflow-hidden"
    >
      {/* Top Organization Header Band */}
      <div className="bg-slate-900 text-white px-6 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center p-1.5 shrink-0 shadow-sm">
            <Image
              src="/icons/logo.png"
              alt="Peaceful Paws Memorial Services Logo"
              width={36}
              height={36}
              unoptimized
              className="w-9 h-9 object-contain"
            />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              PEACEFUL PAWS MEMORIAL SERVICES
            </h1>
            <p className="text-xs font-semibold text-blue-200 mt-0.5">{bill.locationName}</p>
            <p className="text-[11px] text-slate-300 mt-0.5 max-w-md leading-relaxed">
              {bill.locationAddress}
            </p>
            <p className="text-[11px] text-slate-300 font-mono mt-0.5">
              Phone: {bill.locationPhone}
            </p>
          </div>
        </div>

        <div
          className={`px-5 py-3 rounded-xl text-center shrink-0 ${
            isCancelled
              ? 'bg-rose-600 text-white'
              : 'bg-blue-600 text-white'
          }`}
        >
          <div className="text-sm font-black tracking-wider uppercase">
            {isCancelled ? 'CANCELLED BILL' : 'BILL CUM RECEIPT'}
          </div>
          <div className="text-[10px] font-bold tracking-widest uppercase opacity-90 mt-0.5">
            {isCancelled ? 'VOID / REVERSED' : 'ORIGINAL • PAID IN FULL'}
          </div>
        </div>
      </div>

      {/* Body Padding */}
      <div className="p-6 sm:p-8 space-y-6 text-slate-900">
        {isCancelled && (
          <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-4 flex items-start space-x-2.5 text-xs">
            <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold uppercase">This Bill cum Receipt Has Been Cancelled</p>
              {bill.cancelReason && (
                <p className="mt-0.5 text-rose-800">Reason: {bill.cancelReason}</p>
              )}
            </div>
          </div>
        )}

        {/* Bill Metadata Strip */}
        <div className="bill-surface-subtle grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Bill / Receipt Number
            </span>
            <span className="font-mono font-extrabold text-sm text-slate-900 block mt-0.5">
              {bill.billNumber}
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              Branch: {bill.locationCode}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Date &amp; Financial Year
            </span>
            <span className="font-bold text-slate-900 block mt-0.5">{issuedDateTime}</span>
            <span className="text-[11px] text-slate-500 font-mono">{bill.financialYear}</span>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Payment Mode &amp; Status
            </span>
            <div className="flex items-center space-x-2 mt-0.5">
              <span className="font-bold text-slate-900">
                {formatPaymentLabel(bill.paymentMethod)}
              </span>
              <span
                className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isCancelled
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {!isCancelled && <CheckCircle2 className="w-3 h-3" />}
                <span>{bill.status}</span>
              </span>
            </div>
            {issuedByStaff && (
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Issued by: {issuedByStaff}
              </span>
            )}
          </div>
        </div>

        {/* Customer & Pet Memorial Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 block">
              Received With Thanks From
            </span>
            <div className="text-sm font-extrabold text-slate-900">{bill.customerName}</div>
            <div className="text-slate-700 font-mono">Mobile: {bill.customerPhone}</div>
            <div className="text-slate-600 leading-relaxed">Address: {bill.customerAddress}</div>
          </div>

          <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 block">
              Pet Memorial Details
            </span>
            <div className="text-sm font-extrabold text-slate-900">
              {bill.petName}{' '}
              <span className="font-semibold text-slate-600">({bill.petType})</span>
            </div>
            <div className="text-slate-700">
              Service:{' '}
              <strong className="text-slate-900">
                {bill.sourceType === 'RENEWAL'
                  ? 'Annual Name Plate Subscription Renewal'
                  : bill.serviceType === 'CREMATION'
                  ? 'Private Cremation Service'
                  : 'Burial & Memorial Service'}
              </strong>
            </div>
            {bill.petBreed && (
              <div className="text-slate-600">Breed: {bill.petBreed}</div>
            )}
            {bill.tagSerial && (
              <div className="text-blue-700 font-mono font-bold pt-0.5">
                Name Plate Tag: #{bill.tagSerial}
              </div>
            )}
          </div>
        </div>

        {/* Itemized Services Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 w-10">#</th>
                <th className="py-3 px-4">Service / Package Description</th>
                <th className="py-3 px-4 text-center w-16">Qty</th>
                <th className="py-3 px-4 text-right w-28">Rate (₹)</th>
                <th className="py-3 px-4 text-right w-32">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {bill.lineItems.map((item, idx) => (
                <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                  <td className="py-3 px-4 font-mono text-slate-500">{idx + 1}</td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{item.itemName}</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wide">
                      {item.itemCategory.replace('_', ' ')}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-slate-700">
                    {item.quantity}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-700">
                    ₹{item.unitPrice.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                    ₹{item.lineTotal.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary & Totals Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div className="space-y-2 text-xs text-slate-600">
            {bill.comboPackageName && (
              <div className="bg-blue-50 border border-blue-200 text-blue-900 px-3.5 py-2 rounded-lg font-semibold">
                Package Applied: {bill.comboPackageName}
              </div>
            )}
            {'notes' in bill && bill.notes && (
              <div className="bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2 rounded-lg text-[11px] leading-relaxed">
                <span className="font-bold text-slate-800">Payment &amp; Billing Reference: </span>
                {bill.notes}
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-slate-500">
              <strong>Tax Note:</strong> Exempt / Non-GST Pet Memorial Service. Full payment
              received against the services listed above.
            </p>
          </div>

          <div className="bill-surface-subtle bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono font-semibold text-slate-900">
                ₹{bill.subtotal.toLocaleString('en-IN')}
              </span>
            </div>

            {bill.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>
                  {bill.sourceType === 'RENEWAL' ? 'Renewal Discount' : 'Package Discount'}
                </span>
                <span className="font-mono">- ₹{bill.discountAmount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="border-t border-slate-300 pt-2.5 flex justify-between items-center">
              <span className="font-extrabold text-sm text-slate-900">TOTAL PAID</span>
              <span className="font-mono font-black text-lg text-blue-700">
                ₹{bill.totalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

        {/* Amount in Words */}
        <div className="bg-blue-50/90 border border-blue-200 rounded-xl px-4 py-3 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
            Amount Received (In Words)
          </span>
          <span className="font-extrabold text-slate-900 text-sm block mt-0.5">
            {bill.amountInWords}
          </span>
        </div>

        {/* QR Code + Condolence Footer + Authorized Signatory */}
        <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="flex items-center space-x-4">
            {bill.qrCodeUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bill.qrCodeUrl}
                alt={`QR Code for Name Plate ${bill.tagSerial || ''}`}
                className="w-20 h-20 rounded-xl border border-slate-300 bg-white p-1 shrink-0"
              />
            )}
            <div className="text-xs space-y-1">
              <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>In loving memory of {bill.petName}</span>
              </div>
              {bill.tagSerial && (
                <p className="text-[11px] font-mono text-blue-700 font-semibold">
                  Name Plate Serial: #{bill.tagSerial}
                  {bill.sourceType === 'RENEWAL' ? ' • Renewal Receipt' : ' • Valid for 1 Year'}
                </p>
              )}
              <p className="text-[11px] text-slate-500 max-w-sm leading-relaxed">
                Thank you for allowing Peaceful Paws Memorial Services to honor your beloved
                companion with dignity.
              </p>
            </div>
          </div>

          <div className="text-center sm:text-right shrink-0 pt-4 sm:pt-0">
            <div className="w-40 border-t border-slate-400 pt-1.5 mx-auto sm:ml-auto sm:mr-0">
              <div className="text-xs font-bold text-slate-900">Authorized Signatory</div>
              <div className="text-[10px] text-slate-500">Peaceful Paws Memorial Services</div>
            </div>
          </div>
        </div>

        <p className="text-center text-[10px] text-slate-400 pt-2">
          This is a computer-generated Bill cum Receipt and does not require a physical signature.
        </p>
      </div>
    </article>
  );
};

'use client';

import React, { useEffect, useState } from 'react';
import {
  Receipt,
  Calendar,
  Building2,
  Package,
  Download,
  Eye,
  Search,
  CheckCircle2,
  Ban,
  Loader2,
  X,
  Wallet,
  CreditCard,
  FileSpreadsheet,
} from 'lucide-react';
import type {
  AppUser,
  BillRecord,
  BillsAccountingResponse,
  Location,
  ServiceItem,
} from '../lib/types';
import { isAdminRole } from '../lib/types';
import { apiClient } from '../lib/apiClient';

interface BillingRegisterProps {
  currentUser: AppUser;
  locations: Location[];
  services: ServiceItem[];
  activeLocationId: string;
  onViewBill: (bill: BillRecord) => void;
  onBillsChanged?: () => void;
}

type DatePreset = 'TODAY' | 'YESTERDAY' | '7D' | 'THIS_MONTH' | 'LAST_MONTH' | 'ALL' | 'CUSTOM';
type AccountingTab = 'ALL_BILLS' | 'DATE_WISE' | 'LOCATION_WISE' | 'SERVICE_WISE';

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getPresetDates(preset: DatePreset): { startDate: string; endDate: string } {
  const now = new Date();
  const today = formatIsoDate(now);
  if (preset === 'TODAY') return { startDate: today, endDate: today };
  if (preset === 'YESTERDAY') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const ys = formatIsoDate(y);
    return { startDate: ys, endDate: ys };
  }
  if (preset === '7D') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { startDate: formatIsoDate(start), endDate: today };
  }
  if (preset === 'THIS_MONTH') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { startDate: formatIsoDate(start), endDate: today };
  }
  if (preset === 'LAST_MONTH') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    return { startDate: formatIsoDate(start), endDate: formatIsoDate(end) };
  }
  return { startDate: '', endDate: '' };
}

function csvEscape(val: string | number | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const BillingRegister: React.FC<BillingRegisterProps> = ({
  currentUser,
  locations,
  services,
  activeLocationId,
  onViewBill,
  onBillsChanged,
}) => {
  const isAdmin = isAdminRole(currentUser.role);

  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>(
    isAdmin ? activeLocationId : currentUser.assignedLocationId || 'ALL'
  );
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeSubTab, setActiveSubTab] = useState<AccountingTab>('ALL_BILLS');
  const [report, setReport] = useState<BillsAccountingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Cancel / Void Modal state
  const [cancellingBill, setCancellingBill] = useState<BillRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const effectiveLocFilter = isAdmin
    ? locationFilter
    : currentUser.assignedLocationId || 'ALL';

  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.getBills({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          locationId: effectiveLocFilter,
          serviceId: serviceFilter,
          paymentMethod: paymentFilter,
          status: statusFilter,
          q: searchQuery,
        });
        if (cancelled) return;
        setReport(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load billing records.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    startDate,
    endDate,
    effectiveLocFilter,
    serviceFilter,
    paymentFilter,
    statusFilter,
    searchQuery,
    refreshNonce,
  ]);

  const handleSelectPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'CUSTOM') {
      const { startDate: s, endDate: e } = getPresetDates(preset);
      setStartDate(s);
      setEndDate(e);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingBill || !cancelReason.trim() || cancelSubmitting) return;
    setCancelSubmitting(true);
    try {
      await apiClient.cancelBill(cancellingBill.id, cancelReason.trim());
      setCancellingBill(null);
      setCancelReason('');
      setRefreshNonce((n) => n + 1);
      if (onBillsChanged) onBillsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel bill.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    let headers: string[] = [];
    let rows: (string | number | undefined)[][] = [];
    let fileSuffix = 'all-bills';

    if (activeSubTab === 'DATE_WISE') {
      fileSuffix = 'date-wise';
      headers = ['Date', 'Bills Count', 'Cash (INR)', 'Digital/UPI (INR)', 'Discounts (INR)', 'Net Collected (INR)'];
      rows = report.dateWise.map((r) => [
        r.date,
        r.billCount,
        r.cashAmount,
        r.digitalAmount,
        r.discountAmount,
        r.totalCollected,
      ]);
    } else if (activeSubTab === 'LOCATION_WISE') {
      fileSuffix = 'location-wise';
      headers = ['Branch Code', 'Branch Name', 'Bills Count', 'Cash (INR)', 'Digital/UPI (INR)', 'Net Collected (INR)'];
      rows = report.locationWise.map((r) => [
        r.locationCode,
        r.locationName,
        r.billCount,
        r.cashAmount,
        r.digitalAmount,
        r.totalCollected,
      ]);
    } else if (activeSubTab === 'SERVICE_WISE') {
      fileSuffix = 'service-wise';
      headers = ['Service / Product', 'Category', 'Qty Sold', 'Bills Count', 'Gross Value (INR)', 'Est. Net Revenue (INR)'];
      rows = report.serviceWise.map((r) => [
        r.itemName,
        r.itemCategory,
        r.quantitySold,
        r.billCount,
        r.grossAmount,
        r.estimatedNetAmount,
      ]);
    } else {
      headers = [
        'Bill Number',
        'Date',
        'Financial Year',
        'Type',
        'Status',
        'Branch',
        'Customer Name',
        'Mobile',
        'Pet Name',
        'Services',
        'Subtotal (INR)',
        'Discount (INR)',
        'Total Paid (INR)',
        'Payment Mode',
        'Issued By',
      ];
      rows = report.bills.map((b) => [
        b.billNumber,
        b.billDate,
        b.financialYear,
        b.sourceType,
        b.status,
        b.locationName,
        b.customerName,
        b.customerPhone,
        b.petName,
        b.lineItems.map((li) => li.itemName).join(' + '),
        b.subtotal,
        b.discountAmount,
        b.totalAmount,
        b.paymentMethod,
        b.issuedByStaff,
      ]);
    }

    const csv = [
      headers.map(csvEscape).join(','),
      ...rows.map((row) => row.map(csvEscape).join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `peaceful-paws-${fileSuffix}-${formatIsoDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = report?.summary;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 bg-[#2563EB] text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Bills &amp; Accounting Register
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Complete date-wise, location-wise, and service/product-wise billing ledger with full-screen Bill cum Receipt &amp; CA CSV exports.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!report || report.bills.length === 0}
          className="min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-2 shadow-xs cursor-pointer shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Export CSV for Accounting</span>
        </button>
      </div>

      {/* Accounting Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/90 border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block">
            Net Collection (Paid)
          </span>
          <div className="text-2xl font-black text-[#2563EB] font-mono mt-1">
            ₹{(summary?.netCollected ?? 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-[#64748B] block mt-1">
            Discounts: ₹{(summary?.totalDiscount ?? 0).toLocaleString('en-IN')}
          </span>
        </div>

        <div className="bg-white/90 border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block">
            Bills Issued
          </span>
          <div className="text-2xl font-black text-[#1E293B] font-mono mt-1">
            {summary?.paidBills ?? 0}
          </div>
          <span className="text-[10px] text-[#64748B] block mt-1">
            {summary?.cancelledBills ?? 0} Cancelled / Voided
          </span>
        </div>

        <div className="bg-white/90 border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider flex items-center space-x-1">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Cash Drawer Total</span>
          </span>
          <div className="text-2xl font-black text-emerald-700 font-mono mt-1">
            ₹{(summary?.cashCollected ?? 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-700 block mt-1">Counter cash payments</span>
        </div>

        <div className="bg-white/90 border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider flex items-center space-x-1">
            <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
            <span>UPI / Digital Total</span>
          </span>
          <div className="text-2xl font-black text-indigo-700 font-mono mt-1">
            ₹{(summary?.digitalCollected ?? 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-indigo-700 block mt-1">QR, UPI &amp; WhatsApp Pay</span>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        {/* Quick Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#475569] uppercase tracking-wider mr-1 flex items-center space-x-1">
            <Calendar className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Period:</span>
          </span>
          {(
            [
              { id: 'ALL', label: 'All Time' },
              { id: 'TODAY', label: 'Today' },
              { id: 'YESTERDAY', label: 'Yesterday' },
              { id: '7D', label: 'Last 7 Days' },
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'LAST_MONTH', label: 'Last Month' },
              { id: 'CUSTOM', label: 'Custom Range' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                datePreset === p.id
                  ? 'bg-[#2563EB] text-white shadow-2xs'
                  : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-[#F1F5F9]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {datePreset === 'CUSTOM' && (
            <>
              <input
                type="date"
                aria-label="Start Date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 text-[#1E293B] font-mono"
              />
              <input
                type="date"
                aria-label="End Date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 text-[#1E293B] font-mono"
              />
            </>
          )}

          {isAdmin && (
            <select
              aria-label="Filter by Branch Location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 font-semibold text-[#1E293B] cursor-pointer"
            >
              <option value="ALL">All Branch Locations</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by Service or Product"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 font-semibold text-[#1E293B] cursor-pointer"
          >
            <option value="ALL">All Services &amp; Products</option>
            {services.map((srv) => (
              <option key={srv.id} value={srv.id}>
                {srv.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Payment Method"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 font-semibold text-[#1E293B] cursor-pointer"
          >
            <option value="ALL">All Payment Modes</option>
            <option value="CASH">Cash</option>
            <option value="QR_CODE">UPI / QR</option>
            <option value="ONLINE_UPI">Online Bank UPI</option>
            <option value="WHATSAPP_PAY_LINK">WhatsApp Pay Link</option>
          </select>

          <select
            aria-label="Filter by Bill Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-1.5 font-semibold text-[#1E293B] cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid Only</option>
            <option value="CANCELLED">Cancelled Only</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Bill #, customer, pet..."
              aria-label="Search bills"
              className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl pl-8 pr-7 py-1.5 text-[#1E293B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Accounting View Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL_BILLS', label: 'All Bills Register', icon: Receipt },
            { id: 'DATE_WISE', label: 'Date-Wise Report', icon: Calendar },
            { id: 'LOCATION_WISE', label: 'Location-Wise Report', icon: Building2 },
            { id: 'SERVICE_WISE', label: 'Service / Product-Wise', icon: Package },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
                active
                  ? 'bg-[#1E293B] text-white shadow-xs'
                  : 'bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Content Area */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-10 flex items-center justify-center space-x-2 text-xs text-[#64748B] font-semibold">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>Loading billing &amp; accounting ledger...</span>
          </div>
        ) : activeSubTab === 'ALL_BILLS' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-4">Bill # &amp; Date</th>
                  <th className="p-4">Branch</th>
                  <th className="p-4">Customer &amp; Pet</th>
                  <th className="p-4">Services / Package</th>
                  <th className="p-4 text-right">Amount Paid</th>
                  <th className="p-4">Status &amp; Mode</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {!report || report.bills.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#64748B]">
                      No bills match your selected filters. Create a customer booking or renewal to generate an official Bill cum Receipt.
                    </td>
                  </tr>
                ) : (
                  report.bills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="p-4">
                        <div className="font-mono font-bold text-[#2563EB]">{bill.billNumber}</div>
                        <div className="text-[11px] text-[#64748B] font-mono">{bill.billDate}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-[#1E293B]">{bill.locationName}</div>
                        <span className="text-[10px] font-mono text-[#64748B]">
                          {bill.locationCode}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-[#1E293B]">{bill.customerName}</div>
                        <div className="text-[11px] text-[#64748B]">
                          Pet: <strong>{bill.petName}</strong> • {bill.customerPhone}
                        </div>
                      </td>
                      <td className="p-4 max-w-[220px]">
                        <div className="font-semibold text-[#1E293B] truncate">
                          {bill.comboPackageName || bill.lineItems.map((i) => i.itemName).join(', ')}
                        </div>
                        <span className="text-[10px] text-[#64748B]">
                          {bill.lineItems.length} item(s) • {bill.sourceType}
                        </span>
                      </td>
                      <td className="p-4 text-right font-mono font-extrabold text-[#1E293B]">
                        ₹{bill.totalAmount.toLocaleString('en-IN')}
                        {bill.discountAmount > 0 && (
                          <span className="block text-[10px] text-emerald-700 font-normal">
                            Saved ₹{bill.discountAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="p-4 space-y-1">
                        <span
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            bill.status === 'CANCELLED'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {bill.status === 'PAID' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Ban className="w-3 h-3" />
                          )}
                          <span>{bill.status}</span>
                        </span>
                        <div className="text-[10px] font-mono text-[#64748B]">
                          {bill.paymentMethod}
                          {bill.whatsappSentAt && (
                            <span className="ml-1.5 text-emerald-700 font-bold">• WA ✓</span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewBill(bill)}
                            className="min-h-[34px] px-2.5 py-1 bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-blue-200 rounded-lg font-bold text-[11px] inline-flex items-center space-x-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Bill</span>
                          </button>
                          <a
                            href={`/api/bills/${encodeURIComponent(bill.id)}/pdf?download=1`}
                            download
                            title="Download PDF"
                            className="min-h-[34px] px-2 py-1 bg-slate-100 hover:bg-slate-200 text-[#1E293B] rounded-lg inline-flex items-center justify-center"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          {isAdmin && bill.status === 'PAID' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancellingBill(bill);
                                setCancelReason('');
                              }}
                              title="Void / Cancel Bill"
                              className="min-h-[34px] px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg inline-flex items-center justify-center cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activeSubTab === 'DATE_WISE' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-4">Date</th>
                  <th className="p-4 text-center">Paid Bills</th>
                  <th className="p-4 text-right">Cash (₹)</th>
                  <th className="p-4 text-right">Digital / UPI (₹)</th>
                  <th className="p-4 text-right">Discounts (₹)</th>
                  <th className="p-4 text-right">Total Collected (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {!report || report.dateWise.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#64748B]">
                      No paid bills found for date-wise summary.
                    </td>
                  </tr>
                ) : (
                  report.dateWise.map((row) => (
                    <tr key={row.date} className="hover:bg-[#F8FAFC]">
                      <td className="p-4 font-mono font-bold text-[#1E293B]">{row.date}</td>
                      <td className="p-4 text-center font-mono font-bold">{row.billCount}</td>
                      <td className="p-4 text-right font-mono text-emerald-700">
                        ₹{row.cashAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono text-indigo-700">
                        ₹{row.digitalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono text-[#64748B]">
                        ₹{row.discountAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono font-extrabold text-[#2563EB]">
                        ₹{row.totalCollected.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activeSubTab === 'LOCATION_WISE' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-4">Branch Location</th>
                  <th className="p-4 text-center">Paid Bills</th>
                  <th className="p-4 text-right">Cash (₹)</th>
                  <th className="p-4 text-right">Digital / UPI (₹)</th>
                  <th className="p-4 text-right">Total Collected (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {!report || report.locationWise.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#64748B]">
                      No paid bills found for location-wise summary.
                    </td>
                  </tr>
                ) : (
                  report.locationWise.map((row) => (
                    <tr key={row.locationId} className="hover:bg-[#F8FAFC]">
                      <td className="p-4">
                        <div className="font-bold text-[#1E293B]">{row.locationName}</div>
                        <span className="text-[10px] font-mono text-[#64748B]">
                          {row.locationCode}
                        </span>
                      </td>
                      <td className="p-4 text-center font-mono font-bold">{row.billCount}</td>
                      <td className="p-4 text-right font-mono text-emerald-700">
                        ₹{row.cashAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono text-indigo-700">
                        ₹{row.digitalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono font-extrabold text-[#2563EB]">
                        ₹{row.totalCollected.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-4">Service / Product</th>
                  <th className="p-4">Category</th>
                  <th className="p-4 text-center">Qty Sold</th>
                  <th className="p-4 text-right">Gross Value (₹)</th>
                  <th className="p-4 text-right">Net Realized (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {!report || report.serviceWise.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#64748B]">
                      No service/product billing lines found.
                    </td>
                  </tr>
                ) : (
                  report.serviceWise.map((row) => (
                    <tr key={row.serviceKey} className="hover:bg-[#F8FAFC]">
                      <td className="p-4 font-bold text-[#1E293B]">{row.itemName}</td>
                      <td className="p-4">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-mono text-[10px] font-bold">
                          {row.itemCategory}
                        </span>
                      </td>
                      <td className="p-4 text-center font-mono font-bold">{row.quantitySold}</td>
                      <td className="p-4 text-right font-mono text-[#64748B]">
                        ₹{row.grossAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-mono font-extrabold text-[#2563EB]">
                        ₹{row.estimatedNetAmount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cancel / Void Bill Modal */}
      {cancellingBill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-bold text-base text-[#1E293B]">
                Void / Cancel Bill #{cancellingBill.billNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancellingBill(null)}
                className="p-1 text-[#64748B] hover:text-[#1E293B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569]">
              For CA accounting compliance, bills are never deleted. Voiding marks this bill as{' '}
              <strong className="text-rose-700">CANCELLED</strong> and excludes it from collected
              totals while preserving sequential numbering.
            </p>
            <form onSubmit={(e) => void handleConfirmCancel(e)} className="space-y-4 text-xs">
              <div>
                <label htmlFor="cancel-bill-reason" className="block font-semibold text-[#1E293B] mb-1">
                  Reason for Cancellation *
                </label>
                <input
                  id="cancel-bill-reason"
                  type="text"
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Duplicate entry / wrong payment mode"
                  className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-[#1E293B]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancellingBill(null)}
                  className="min-h-[40px] px-4 py-2 border border-[#CBD5E1] rounded-xl font-bold text-[#475569] cursor-pointer"
                >
                  Keep Paid
                </button>
                <button
                  type="submit"
                  disabled={cancelSubmitting}
                  className="min-h-[40px] px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl font-bold cursor-pointer"
                >
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Void Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

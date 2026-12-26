'use client';

import React, { useMemo, useState } from 'react';
import {
  BillRecord,
  NamePlateSubscription,
  ServiceItem,
} from '../lib/types';
import { SubscriptionFilterPeriod } from './Dashboard';
import {
  Tag,
  Send,
  RefreshCw,
  Search,
  CheckCircle2,
  X,
  ShieldCheck,
  Receipt,
  Clock,
} from 'lucide-react';

interface NamePlateSubscriptionsProps {
  subscriptions: NamePlateSubscription[];
  services: ServiceItem[];
  bills: BillRecord[];
  onStartRenewal: (sub: NamePlateSubscription) => void;
  onLogReminder?: (subId: string) => Promise<void>;
  onViewBill?: (bill: BillRecord) => void;
  initialFilterPeriod?: SubscriptionFilterPeriod;
  globalSearchTerm?: string;
}

function formatReminderTimestamp(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NamePlateSubscriptions: React.FC<NamePlateSubscriptionsProps> = ({
  subscriptions,
  services,
  bills,
  onStartRenewal,
  onLogReminder,
  onViewBill,
  initialFilterPeriod = 'ALL',
  globalSearchTerm = '',
}) => {
  const [filterPeriod, setFilterPeriod] = useState<SubscriptionFilterPeriod>(initialFilterPeriod);
  const [searchTerm, setSearchTerm] = useState('');
  const [sentWhatsappId, setSentWhatsappId] = useState<string | null>(null);

  // Authoritative standard annual Name Plate fee from active Service Master
  const standardAnnualRate = useMemo(() => {
    const activeNamePlate = services.find((s) => s.category === 'NAME_PLATE' && s.active !== false);
    return activeNamePlate?.price ?? 5000;
  }, [services]);

  // Index bills by subscriptionId for quick Last Bill inspection
  const billsBySubId = useMemo(() => {
    const map = new Map<string, BillRecord[]>();
    for (const bill of bills) {
      if (!bill.subscriptionId) continue;
      const list = map.get(bill.subscriptionId) || [];
      list.push(bill);
      map.set(bill.subscriptionId, list);
    }
    return map;
  }, [bills]);

  // Summary counts for Hub KPIs & filter badges
  const summaryCounts = useMemo(() => {
    let expired = 0;
    let d1 = 0;
    let d7 = 0;
    let d15 = 0;
    let d30 = 0;
    let allottedToday = 0;
    let renewedToday = 0;

    for (const sub of subscriptions) {
      if (sub.daysUntilExpiry < 0) expired++;
      if (sub.daysUntilExpiry <= 1) d1++;
      if (sub.daysUntilExpiry <= 7) d7++;
      if (sub.daysUntilExpiry <= 15) d15++;
      if (sub.daysUntilExpiry <= 30) d30++;
      if (sub.isAllottedToday) allottedToday++;
      if (sub.isRenewedToday) renewedToday++;
    }

    return {
      all: subscriptions.length,
      expired,
      d1,
      d7,
      d15,
      d30,
      allottedToday,
      renewedToday,
    };
  }, [subscriptions]);

  const effectiveSearchTerm = searchTerm || globalSearchTerm;

  const filtered = subscriptions.filter((sub) => {
    const q = effectiveSearchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      sub.petName.toLowerCase().includes(q) ||
      sub.customerName.toLowerCase().includes(q) ||
      sub.tagSerial.toLowerCase().includes(q) ||
      sub.whatsappNumber.toLowerCase().includes(q) ||
      (sub.locationName || '').toLowerCase().includes(q);

    let matchesFilter = true;
    if (filterPeriod === 'EXPIRED') matchesFilter = sub.daysUntilExpiry < 0;
    if (filterPeriod === '1d') matchesFilter = sub.daysUntilExpiry <= 1;
    if (filterPeriod === '7d') matchesFilter = sub.daysUntilExpiry <= 7;
    if (filterPeriod === '15d') matchesFilter = sub.daysUntilExpiry <= 15;
    if (filterPeriod === '30d') matchesFilter = sub.daysUntilExpiry <= 30;
    if (filterPeriod === 'TODAY_ALLOTTED') matchesFilter = !!sub.isAllottedToday;
    if (filterPeriod === 'TODAY_RENEWED') matchesFilter = !!sub.isRenewedToday;

    return matchesSearch && matchesFilter;
  });

  const handleSendWhatsappReminder = (sub: NamePlateSubscription) => {
    setSentWhatsappId(sub.id);
    const digitsOnly = sub.whatsappNumber.replace(/[^0-9]/g, '');
    const formattedFee = standardAnnualRate.toLocaleString('en-IN');
    const msg = `Dear ${sub.customerName}, your Name Plate Subscription for ${sub.petName} (Tag ${sub.tagSerial}) expires on ${sub.expiryDate}. Please contact ${sub.locationName || 'Peaceful Paws Memorial'} to choose your renewal plan (6 Months / 1 Year ₹${formattedFee} / Multi-Year) and receive your official receipt.`;
    const url = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    if (onLogReminder) {
      void onLogReminder(sub.id);
    }
    setTimeout(() => setSentWhatsappId(null), 4000);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 bg-[#2563EB] text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <Tag className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Name Plate Subscriptions &amp; Expiry Hub
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Standard Tariff:{' '}
              <strong className="font-mono text-[#1E293B]">
                ₹{standardAnnualRate.toLocaleString('en-IN')}/year
              </strong>{' '}
              • Click <strong>Renew &amp; Bill</strong> to auto-fill customer, pet &amp; service details on the unified Billing Screen.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center space-x-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold self-start md:self-center">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Unified Verified Billing Flow</span>
        </div>
      </div>

      {/* Interactive Hub KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            id: 'ALL' as SubscriptionFilterPeriod,
            label: 'Total Subscriptions',
            value: summaryCounts.all,
            accent: 'border-[#E2E8F0] text-[#1E293B]',
            badge: 'bg-slate-100 text-slate-700',
          },
          {
            id: 'EXPIRED' as SubscriptionFilterPeriod,
            label: 'Expired / Overdue',
            value: summaryCounts.expired,
            accent: 'border-rose-200 text-rose-800',
            badge: 'bg-rose-50 text-rose-700',
          },
          {
            id: '7d' as SubscriptionFilterPeriod,
            label: 'Expiring ≤ 7 Days',
            value: summaryCounts.d7,
            accent: 'border-amber-200 text-amber-800',
            badge: 'bg-amber-50 text-amber-800',
          },
          {
            id: '30d' as SubscriptionFilterPeriod,
            label: 'Expiring ≤ 30 Days',
            value: summaryCounts.d30,
            accent: 'border-blue-200 text-[#2563EB]',
            badge: 'bg-[#EFF6FF] text-[#2563EB]',
          },
          {
            id: 'TODAY_RENEWED' as SubscriptionFilterPeriod,
            label: 'Renewed Today',
            value: summaryCounts.renewedToday,
            accent: 'border-emerald-200 text-emerald-800',
            badge: 'bg-emerald-50 text-emerald-700',
          },
        ].map((card) => {
          const isActive = filterPeriod === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setFilterPeriod(card.id)}
              className={`bg-white/95 border rounded-2xl p-3.5 text-left transition-all cursor-pointer shadow-2xs hover:shadow-xs ${
                isActive ? 'ring-2 ring-[#2563EB] border-[#2563EB]' : card.accent
              }`}
            >
              <span className="text-[11px] font-bold text-[#64748B] block truncate">
                {card.label}
              </span>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono">{card.value}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${card.badge}`}>
                  {isActive ? 'Viewing' : 'Filter'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Toolbar Tabs & Search */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Subscription expiry filters"
        >
          {[
            { id: 'ALL', label: 'All', count: summaryCounts.all },
            { id: 'EXPIRED', label: 'Expired', count: summaryCounts.expired },
            { id: '1d', label: '≤ 1 Day', count: summaryCounts.d1 },
            { id: '7d', label: '≤ 7 Days', count: summaryCounts.d7 },
            { id: '15d', label: '≤ 15 Days', count: summaryCounts.d15 },
            { id: '30d', label: '≤ 30 Days', count: summaryCounts.d30 },
            { id: 'TODAY_ALLOTTED', label: 'Allotted Today', count: summaryCounts.allottedToday },
            { id: 'TODAY_RENEWED', label: 'Renewed Today', count: summaryCounts.renewedToday },
          ].map((tab) => {
            const isSelected = filterPeriod === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFilterPeriod(tab.id as SubscriptionFilterPeriod)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer inline-flex items-center space-x-1.5 ${
                  isSelected
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-[#F1F5F9] hover:text-[#1E293B]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search customer, pet, tag, phone..."
            aria-label="Filter subscriptions by customer, pet, tag, or phone"
            className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl pl-9 pr-8 py-1.5 text-xs text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E293B] p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
              <tr>
                <th className="p-4">Serial Tag &amp; Pet</th>
                <th className="p-4">Customer &amp; Reminder</th>
                <th className="p-4">Branch &amp; Paid Ledger</th>
                <th className="p-4">Expiry &amp; Countdown</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#64748B] text-xs">
                    No subscriptions match the selected filter.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setFilterPeriod('ALL');
                        setSearchTerm('');
                      }}
                      className="text-[#2563EB] font-bold hover:underline ml-1 cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((sub) => {
                  const subBills = billsBySubId.get(sub.id) || [];
                  const latestBill = subBills[0];
                  const reminderLabel = formatReminderTimestamp(sub.lastReminderSentAt);

                  return (
                    <tr key={sub.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="p-4">
                        <div className="font-bold text-[#1E293B] text-sm">{sub.petName}</div>
                        <div className="font-mono text-[#2563EB] font-bold text-[11px]">
                          {sub.tagSerial}
                        </div>
                        {sub.allotmentDate && (
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            Allotted: {sub.allotmentDate}
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        <div className="font-bold text-[#1E293B]">{sub.customerName}</div>
                        <div className="text-[#64748B] text-[11px] font-mono">
                          {sub.whatsappNumber}
                        </div>
                        {reminderLabel && (
                          <div className="inline-flex items-center space-x-1 mt-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium">
                            <Clock className="w-2.5 h-2.5" />
                            <span>Reminded {reminderLabel}</span>
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        <div className="font-semibold text-[#475569]">
                          {sub.locationName || 'Memorial Branch'}
                        </div>
                        <div className="text-[11px] font-mono font-bold text-emerald-700 mt-0.5">
                          Total Paid: ₹{sub.amountPaid.toLocaleString('en-IN')}
                        </div>
                        {latestBill && onViewBill && (
                          <button
                            type="button"
                            onClick={() => onViewBill(latestBill)}
                            className="mt-1 inline-flex items-center space-x-1 text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <Receipt className="w-3 h-3" />
                            <span>Last Bill: {latestBill.billNumber}</span>
                          </button>
                        )}
                      </td>

                      <td className="p-4">
                        <div
                          className={`font-mono font-bold ${
                            sub.daysUntilExpiry < 0
                              ? 'text-rose-700'
                              : sub.daysUntilExpiry <= 7
                              ? 'text-amber-800'
                              : 'text-[#1E293B]'
                          }`}
                        >
                          {sub.expiryDate}
                        </div>
                        <span
                          className={`block text-[10px] font-sans font-semibold mt-0.5 ${
                            sub.daysUntilExpiry < 0
                              ? 'text-rose-600'
                              : sub.daysUntilExpiry <= 7
                              ? 'text-amber-700'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {sub.daysUntilExpiry < 0
                            ? `Expired ${Math.abs(sub.daysUntilExpiry)} days ago`
                            : sub.daysUntilExpiry === 0
                            ? 'Expires today'
                            : `${sub.daysUntilExpiry} days remaining`}
                        </span>
                      </td>

                      <td className="p-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            sub.daysUntilExpiry < 0
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : sub.isAllottedToday
                              ? 'bg-purple-50 text-purple-800 border border-purple-200'
                              : sub.isRenewedToday
                              ? 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                              : sub.daysUntilExpiry <= 7
                              ? 'bg-amber-50 text-amber-800 border border-amber-300'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {sub.daysUntilExpiry < 0
                            ? 'Expired'
                            : sub.isAllottedToday
                            ? 'Allotted Today'
                            : sub.isRenewedToday
                            ? 'Renewed Today'
                            : sub.daysUntilExpiry <= 7
                            ? 'Expiring Soon'
                            : 'Active'}
                        </span>
                      </td>

                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleSendWhatsappReminder(sub)}
                            className="min-h-[38px] px-3 py-1.5 bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-blue-200 rounded-xl font-bold text-xs transition-colors inline-flex items-center space-x-1.5 cursor-pointer whitespace-nowrap"
                          >
                            {sentWhatsappId === sub.id ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Sent</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onStartRenewal(sub)}
                            className="min-h-[38px] px-3.5 py-1.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-bold text-xs transition-colors inline-flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shadow-2xs"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Renew &amp; Bill</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

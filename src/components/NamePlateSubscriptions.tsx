'use client';

import React, { useMemo, useState } from 'react';
import {
  BillRecord,
  NamePlateSubscription,
  PaymentMethod,
  RenewSubscriptionInput,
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
  Loader2,
  ShieldCheck,
  Calendar,
  CreditCard,
  Banknote,
  QrCode,
  MessageSquare,
  Receipt,
  AlertCircle,
  Clock,
  RotateCcw,
  FileText,
  Sparkles,
} from 'lucide-react';

interface NamePlateSubscriptionsProps {
  subscriptions: NamePlateSubscription[];
  services: ServiceItem[];
  bills: BillRecord[];
  onRenew: (subId: string, input: RenewSubscriptionInput) => Promise<void>;
  onLogReminder?: (subId: string) => Promise<void>;
  onViewBill?: (bill: BillRecord) => void;
  initialFilterPeriod?: SubscriptionFilterPeriod;
  globalSearchTerm?: string;
}

const DURATION_PRESETS: { months: number; label: string; badge?: string }[] = [
  { months: 6, label: '6 Months' },
  { months: 12, label: '1 Year', badge: 'Standard' },
  { months: 24, label: '2 Years' },
  { months: 36, label: '3 Years' },
  { months: 60, label: '5 Years' },
];

const PAYMENT_OPTIONS: {
  id: PaymentMethod;
  label: string;
  subtitle: string;
  requiresRef: boolean;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'CASH',
    label: 'Cash / Counter',
    subtitle: 'Received at branch desk',
    requiresRef: false,
    icon: Banknote,
  },
  {
    id: 'QR_CODE',
    label: 'Instant QR Code',
    subtitle: 'Branch UPI QR scan',
    requiresRef: true,
    icon: QrCode,
  },
  {
    id: 'ONLINE_UPI',
    label: 'Online UPI / Bank',
    subtitle: 'GPay / PhonePe / NEFT',
    requiresRef: true,
    icon: CreditCard,
  },
  {
    id: 'WHATSAPP_PAY_LINK',
    label: 'WhatsApp Pay Link',
    subtitle: 'Paid via WhatsApp link',
    requiresRef: true,
    icon: MessageSquare,
  },
];

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonthsIsoDate(baseIsoDate: string, months: number): string {
  const parts = baseIsoDate.split('-').map(Number);
  const year =
    parts.length === 3 && !parts.some(Number.isNaN) ? parts[0] : new Date().getUTCFullYear();
  const monthIndex =
    parts.length === 3 && !parts.some(Number.isNaN) ? parts[1] - 1 : new Date().getUTCMonth();
  const day =
    parts.length === 3 && !parts.some(Number.isNaN) ? parts[2] : new Date().getUTCDate();

  const totalMonths = monthIndex + months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay)).toISOString().slice(0, 10);
}

function formatDurationLabel(months: number): string {
  const safe = Math.max(1, Math.round(months));
  const years = Math.floor(safe / 12);
  const remMonths = safe % 12;

  if (years > 0 && remMonths === 0) {
    return years === 1 ? '1 Year' : `${years} Years`;
  }
  if (years === 0) {
    return remMonths === 1 ? '1 Month' : `${remMonths} Months`;
  }
  const yPart = years === 1 ? '1 Year' : `${years} Years`;
  const mPart = remMonths === 1 ? '1 Month' : `${remMonths} Months`;
  return `${yPart} ${mPart}`;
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

function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'Cash / Counter';
    case 'QR_CODE':
      return 'Instant QR Code';
    case 'ONLINE_UPI':
      return 'Online UPI / Bank';
    case 'WHATSAPP_PAY_LINK':
      return 'WhatsApp Pay Link';
  }
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h > 0 ? `${ONES[h]} Hundred` : '', twoDigitsToWords(rest)].filter(Boolean).join(' ');
}

function numberToIndianWordsClient(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n === 0) return 'Rupees Zero Only';
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const remainder = n % 1_000;
  const parts: string[] = [];
  if (crore > 0) parts.push(`${crore < 100 ? twoDigitsToWords(crore) : threeDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (remainder > 0) parts.push(threeDigitsToWords(remainder));
  return `Rupees ${parts.join(' ')} Only`;
}

export const NamePlateSubscriptions: React.FC<NamePlateSubscriptionsProps> = ({
  subscriptions,
  services,
  bills,
  onRenew,
  onLogReminder,
  onViewBill,
  initialFilterPeriod = 'ALL',
  globalSearchTerm = '',
}) => {
  const [filterPeriod, setFilterPeriod] = useState<SubscriptionFilterPeriod>(initialFilterPeriod);
  const [searchTerm, setSearchTerm] = useState('');
  const [sentWhatsappId, setSentWhatsappId] = useState<string | null>(null);

  // Renewal & Payment Verification Billing Modal State
  const [activeSub, setActiveSub] = useState<NamePlateSubscription | null>(null);
  const [durationMonths, setDurationMonths] = useState<number>(12);
  const [isCustomDuration, setIsCustomDuration] = useState<boolean>(false);
  const [customMonthsInput, setCustomMonthsInput] = useState<string>('12');
  const [billedAmountInput, setBilledAmountInput] = useState<string>('5000');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('ONLINE_UPI');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(getTodayIsoLocal());
  const [notes, setNotes] = useState<string>('');
  const [paymentVerified, setPaymentVerified] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Authoritative standard annual Name Plate fee from active Service Master
  const standardAnnualRate = useMemo(() => {
    const activeNamePlate = services.find((s) => s.category === 'NAME_PLATE' && s.active !== false);
    return activeNamePlate?.price ?? 5000;
  }, [services]);

  // Index bills by subscriptionId for fast billing history lookup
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

  const openRenewalBillingModal = (sub: NamePlateSubscription) => {
    const defaultMonths = 12;
    const defaultPrice = Math.round((standardAnnualRate * defaultMonths) / 12);
    setActiveSub(sub);
    setDurationMonths(defaultMonths);
    setIsCustomDuration(false);
    setCustomMonthsInput(String(defaultMonths));
    setBilledAmountInput(String(defaultPrice));
    setDiscountInput('0');
    setPaymentMethod('ONLINE_UPI');
    setPaymentReference('');
    setPaymentDate(getTodayIsoLocal());
    setNotes('');
    setPaymentVerified(false);
    setModalError(null);
  };

  const closeRenewalModal = () => {
    if (submitting) return;
    setActiveSub(null);
    setModalError(null);
  };

  const handleSelectPresetMonths = (months: number) => {
    setIsCustomDuration(false);
    setDurationMonths(months);
    setCustomMonthsInput(String(months));
    const proRated = Math.round((standardAnnualRate * months) / 12);
    setBilledAmountInput(String(proRated));
    setModalError(null);
  };

  const handleCustomMonthsChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setCustomMonthsInput(cleaned);
    const parsed = parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
      setDurationMonths(parsed);
      const proRated = Math.round((standardAnnualRate * parsed) / 12);
      setBilledAmountInput(String(proRated));
    }
    setModalError(null);
  };

  // Live modal calculations
  const parsedMonths = isCustomDuration ? parseInt(customMonthsInput || '0', 10) : durationMonths;
  const validMonths = Number.isFinite(parsedMonths) && parsedMonths >= 1 && parsedMonths <= 120;
  const effectiveMonths = validMonths ? parsedMonths : 12;

  const standardProRatedAmount = Math.round((standardAnnualRate * effectiveMonths) / 12);
  const billedAmount = Math.max(0, parseInt(billedAmountInput || '0', 10) || 0);
  const discountAmount = Math.max(0, parseInt(discountInput || '0', 10) || 0);
  const netPayable = billedAmount - discountAmount;
  const isTariffAdjusted = netPayable !== standardProRatedAmount;

  const todayIso = getTodayIsoLocal();
  const effectiveStartDate = activeSub
    ? activeSub.expiryDate > todayIso
      ? activeSub.expiryDate
      : todayIso
    : todayIso;
  const previewNewExpiry = activeSub ? addMonthsIsoDate(effectiveStartDate, effectiveMonths) : '';

  const selectedPaymentMeta =
    PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod) || PAYMENT_OPTIONS[0];
  const needsReference = selectedPaymentMeta.requiresRef;
  const hasValidReference = !needsReference || paymentReference.trim().length >= 4;

  const canSubmitRenewal =
    Boolean(activeSub) &&
    validMonths &&
    billedAmount >= 1 &&
    discountAmount >= 0 &&
    netPayable >= 1 &&
    Boolean(paymentDate) &&
    hasValidReference &&
    paymentVerified &&
    !submitting;

  const handleSubmitRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSub) return;

    if (!validMonths) {
      setModalError('Please enter a valid renewal period between 1 and 120 months.');
      return;
    }
    if (billedAmount < 1) {
      setModalError('Subscription amount must be at least ₹1.');
      return;
    }
    if (discountAmount >= billedAmount) {
      setModalError('Discount cannot equal or exceed the subscription amount.');
      return;
    }
    if (needsReference && paymentReference.trim().length < 4) {
      setModalError(
        `Please enter a valid Transaction Reference / UTR (min 4 characters) for ${selectedPaymentMeta.label}.`
      );
      return;
    }
    if (!paymentVerified) {
      setModalError('You must confirm payment verification before issuing an official renewal bill.');
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      await onRenew(activeSub.id, {
        durationMonths: effectiveMonths,
        billedAmount,
        discountAmount,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paymentDate,
        paymentVerified: true,
        notes: notes.trim(),
      });
      setActiveSub(null);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to process renewal bill. Please check details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeSubBills = activeSub ? billsBySubId.get(activeSub.id) || [] : [];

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
              • Flexible multi-period renewals (6m / 1–5 yrs) with mandatory payment verification &amp; official billing.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center space-x-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold self-start md:self-center">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Verified Billing Mode Active</span>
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
                            onClick={() => openRenewalBillingModal(sub)}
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

      {/* Full Renewal Billing & Payment Verification Modal */}
      {activeSub && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="renewal-billing-modal-title"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1">
                <div className="inline-flex items-center space-x-1.5 text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30 px-2.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified Subscription Renewal &amp; Billing</span>
                </div>
                <h3
                  id="renewal-billing-modal-title"
                  className="text-base sm:text-lg font-extrabold tracking-tight"
                >
                  Renew Name Plate — {activeSub.petName}{' '}
                  <span className="font-mono text-blue-300 text-sm">({activeSub.tagSerial})</span>
                </h3>
                <p className="text-xs text-slate-300">
                  {activeSub.customerName} • {activeSub.whatsappNumber} •{' '}
                  {activeSub.locationName || 'Memorial Branch'}
                </p>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={closeRenewalModal}
                aria-label="Close renewal billing modal"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form
              onSubmit={handleSubmitRenewal}
              className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5"
            >
              {modalError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 text-xs flex items-start space-x-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column: Step 1 (Period) + Step 2 (Flexible Billing Amount) */}
                <div className="lg:col-span-7 space-y-5">
                  {/* Step 1: Subscription Period Selector */}
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#1E293B] uppercase tracking-wider flex items-center space-x-1.5">
                        <Calendar className="w-4 h-4 text-[#2563EB]" />
                        <span>1. Select Renewal Period</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#2563EB] bg-[#EFF6FF] border border-blue-200 px-2.5 py-0.5 rounded-full">
                        {validMonths ? formatDurationLabel(effectiveMonths) : 'Select Period'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {DURATION_PRESETS.map((preset) => {
                        const selected = !isCustomDuration && durationMonths === preset.months;
                        return (
                          <button
                            key={preset.months}
                            type="button"
                            onClick={() => handleSelectPresetMonths(preset.months)}
                            className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex flex-col items-center justify-center ${
                              selected
                                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                                : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:border-[#2563EB] hover:bg-[#EFF6FF]'
                            }`}
                          >
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomDuration(true);
                          setCustomMonthsInput(String(durationMonths));
                        }}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex flex-col items-center justify-center ${
                          isCustomDuration
                            ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                            : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB] hover:bg-[#EFF6FF]'
                        }`}
                      >
                        <span>Custom</span>
                      </button>
                    </div>

                    {isCustomDuration && (
                      <div className="bg-white border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label
                          htmlFor="custom-duration-months"
                          className="text-xs font-bold text-[#1E293B]"
                        >
                          Custom Duration (in Months, 1–120):
                        </label>
                        <div className="flex items-center space-x-2">
                          <input
                            id="custom-duration-months"
                            type="number"
                            min={1}
                            max={120}
                            value={customMonthsInput}
                            onChange={(e) => handleCustomMonthsChange(e.target.value)}
                            className="w-24 min-h-[38px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-3 py-1.5 text-sm font-mono font-bold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                          <span className="text-xs font-semibold text-[#64748B]">months</span>
                        </div>
                      </div>
                    )}

                    {/* Validity Extension Preview */}
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="bg-white border border-[#E2E8F0] rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                          Current Expiry
                        </span>
                        <span
                          className={`font-mono font-bold text-xs mt-0.5 block ${
                            activeSub.daysUntilExpiry < 0 ? 'text-rose-700' : 'text-[#1E293B]'
                          }`}
                        >
                          {activeSub.expiryDate}
                        </span>
                      </div>
                      <div className="bg-white border border-[#E2E8F0] rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                          Extends From
                        </span>
                        <span className="font-mono font-bold text-xs text-[#1E293B] mt-0.5 block">
                          {effectiveStartDate}
                        </span>
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                          New Expiry Date
                        </span>
                        <span className="font-mono font-extrabold text-xs text-emerald-900 mt-0.5 block">
                          {previewNewExpiry}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Editable Subscription Amount & Billing Calculation */}
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1E293B] uppercase tracking-wider flex items-center space-x-1.5">
                        <Receipt className="w-4 h-4 text-[#2563EB]" />
                        <span>2. Subscription Amount &amp; Billing</span>
                      </span>
                      <div className="flex items-center space-x-2">
                        <span className="text-[11px] text-[#64748B] font-medium">
                          Standard ({formatDurationLabel(effectiveMonths)}):{' '}
                          <strong className="font-mono text-[#1E293B]">
                            ₹{standardProRatedAmount.toLocaleString('en-IN')}
                          </strong>
                        </span>
                        {(billedAmount !== standardProRatedAmount || discountAmount > 0) && (
                          <button
                            type="button"
                            onClick={() => {
                              setBilledAmountInput(String(standardProRatedAmount));
                              setDiscountInput('0');
                            }}
                            className="inline-flex items-center space-x-1 text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="renewal-billed-amount"
                          className="text-[11px] font-bold text-[#475569] block mb-1"
                        >
                          Subscription Amount (₹) <span className="text-rose-600">*</span>
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#64748B]">
                            ₹
                          </span>
                          <input
                            id="renewal-billed-amount"
                            type="number"
                            min={1}
                            max={10000000}
                            required
                            value={billedAmountInput}
                            onChange={(e) => {
                              setBilledAmountInput(e.target.value.replace(/[^0-9]/g, ''));
                              setModalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl pl-8 pr-3 py-2 text-sm font-mono font-extrabold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>
                        <p className="text-[10px] text-[#64748B] mt-1">
                          Editable if tariff changed or custom renewal fee agreed.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="renewal-discount-amount"
                          className="text-[11px] font-bold text-[#475569] block mb-1"
                        >
                          Discount / Concession (₹)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-600">
                            ₹
                          </span>
                          <input
                            id="renewal-discount-amount"
                            type="number"
                            min={0}
                            max={Math.max(0, billedAmount - 1)}
                            value={discountInput}
                            onChange={(e) => {
                              setDiscountInput(e.target.value.replace(/[^0-9]/g, ''));
                              setModalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl pl-8 pr-3 py-2 text-sm font-mono font-bold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>
                        <p className="text-[10px] text-[#64748B] mt-1">
                          Shown transparently as Renewal Discount on official Bill.
                        </p>
                      </div>
                    </div>

                    {/* Live Payable Summary Box */}
                    <div className="bg-white border border-blue-200 rounded-xl p-3.5 space-y-2">
                      <div className="flex justify-between text-xs text-[#475569]">
                        <span>Subscription Subtotal ({formatDurationLabel(effectiveMonths)})</span>
                        <span className="font-mono font-bold text-[#1E293B]">
                          ₹{billedAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                          <span>Renewal Discount</span>
                          <span className="font-mono">
                            - ₹{discountAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <div className="border-t border-[#E2E8F0] pt-2 flex justify-between items-center">
                        <span className="text-xs font-extrabold text-[#1E293B] uppercase">
                          Net Payable Amount
                        </span>
                        <span
                          className={`text-lg font-mono font-black ${
                            netPayable >= 1 ? 'text-[#2563EB]' : 'text-rose-600'
                          }`}
                        >
                          ₹{Math.max(0, netPayable).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {netPayable >= 1 && (
                        <div className="text-[11px] font-semibold text-blue-900 bg-[#EFF6FF] rounded-lg px-2.5 py-1.5">
                          {numberToIndianWordsClient(netPayable)}
                        </div>
                      )}
                      {isTariffAdjusted && netPayable >= 1 && (
                        <div className="flex items-center space-x-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>
                            Amount differs from standard pro-rated tariff (₹
                            {standardProRatedAmount.toLocaleString('en-IN')}). This will be logged
                            on the Bill for full transparency.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Step 3 (Payment Details & Mandatory Verification) + Past Bills */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                    <span className="text-xs font-extrabold text-[#1E293B] uppercase tracking-wider flex items-center space-x-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>3. Payment Details &amp; Verification</span>
                    </span>

                    {/* Payment Method Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      {PAYMENT_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const selected = paymentMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(opt.id);
                              setModalError(null);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB]'
                                : 'bg-white border-[#CBD5E1] hover:border-[#94A3B8]'
                            }`}
                          >
                            <div className="flex items-center space-x-2">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  selected ? 'text-[#2563EB]' : 'text-[#64748B]'
                                }`}
                              />
                              <span
                                className={`text-xs font-bold leading-tight ${
                                  selected ? 'text-[#2563EB]' : 'text-[#1E293B]'
                                }`}
                              >
                                {opt.label}
                              </span>
                            </div>
                            <span className="text-[10px] text-[#64748B] block mt-1">
                              {opt.subtitle}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Payment Date */}
                    <div>
                      <label
                        htmlFor="renewal-payment-date"
                        className="text-[11px] font-bold text-[#475569] block mb-1"
                      >
                        Payment / Bill Date <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="renewal-payment-date"
                        type="date"
                        required
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>

                    {/* Transaction Reference / UTR */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="renewal-payment-ref"
                          className="text-[11px] font-bold text-[#475569]"
                        >
                          {needsReference
                            ? 'UPI UTR / Transaction ID'
                            : 'Cash Receipt / Voucher Ref'}
                          {needsReference && <span className="text-rose-600 ml-0.5">*</span>}
                        </label>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            needsReference
                              ? hasValidReference
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {needsReference ? 'Required' : 'Optional'}
                        </span>
                      </div>
                      <input
                        id="renewal-payment-ref"
                        type="text"
                        maxLength={120}
                        required={needsReference}
                        value={paymentReference}
                        onChange={(e) => {
                          setPaymentReference(e.target.value);
                          setModalError(null);
                        }}
                        placeholder={
                          needsReference
                            ? 'Enter 12-digit UTR / UPI Ref / Txn ID'
                            : 'e.g. Cash Register Entry #12 (Optional)'
                        }
                        className={`w-full min-h-[42px] bg-white border rounded-xl px-3 py-2 text-xs font-mono font-semibold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                          needsReference && paymentReference.length > 0 && !hasValidReference
                            ? 'border-rose-400'
                            : 'border-[#CBD5E1]'
                        }`}
                      />
                      {needsReference && (
                        <p className="text-[10px] text-[#64748B] mt-1">
                          Mandatory to verify digital payments before renewal is approved.
                        </p>
                      )}
                    </div>

                    {/* Billing / Adjustment Notes */}
                    <div>
                      <label
                        htmlFor="renewal-notes"
                        className="text-[11px] font-bold text-[#475569] block mb-1"
                      >
                        Billing Remarks / Price Change Reason{' '}
                        <span className="font-normal text-[#64748B]">(Optional)</span>
                      </label>
                      <textarea
                        id="renewal-notes"
                        rows={2}
                        maxLength={400}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={
                          isTariffAdjusted
                            ? 'e.g. Multi-year loyal customer concession approved by Manager'
                            : 'e.g. Paid at reception by pet owner'
                        }
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] resize-none"
                      />
                    </div>

                    {/* Mandatory Verification Checkbox */}
                    <label
                      htmlFor="renewal-payment-verified"
                      className={`flex items-start space-x-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                        paymentVerified
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-amber-50/80 border-amber-300 text-amber-950'
                      }`}
                    >
                      <input
                        id="renewal-payment-verified"
                        type="checkbox"
                        checked={paymentVerified}
                        onChange={(e) => {
                          setPaymentVerified(e.target.checked);
                          setModalError(null);
                        }}
                        className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                      />
                      <span className="text-[11px] font-semibold leading-relaxed">
                        I confirm that{' '}
                        <strong className="font-mono">
                          ₹{Math.max(0, netPayable).toLocaleString('en-IN')}
                        </strong>{' '}
                        has been received &amp; verified via{' '}
                        <strong>{formatPaymentMethodLabel(paymentMethod)}</strong>
                        {paymentReference.trim() ? (
                          <>
                            {' '}
                            (Ref:{' '}
                            <span className="font-mono">{paymentReference.trim()}</span>)
                          </>
                        ) : null}
                        , and authorize issuing an official sequential Bill cum Receipt.
                      </span>
                    </label>
                  </div>

                  {/* Past Billing History for this Subscription (Built-in Self-Audit Trail) */}
                  {activeSubBills.length > 0 && (
                    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5">
                      <span className="text-[11px] font-extrabold text-[#475569] uppercase tracking-wider flex items-center space-x-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Previous Bills ({activeSubBills.length})</span>
                      </span>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {activeSubBills.map((b) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#1E293B] truncate">
                                {b.billNumber}{' '}
                                <span className="text-[10px] font-sans font-semibold text-[#64748B]">
                                  ({b.sourceType === 'RENEWAL' ? 'Renewal' : 'Booking'})
                                </span>
                              </div>
                              <div className="text-[10px] text-[#64748B]">
                                {b.billDate} • {formatPaymentMethodLabel(b.paymentMethod)}
                              </div>
                            </div>
                            <div className="flex items-center space-x-2 shrink-0">
                              <span
                                className={`font-mono font-bold ${
                                  b.status === 'CANCELLED'
                                    ? 'line-through text-rose-600'
                                    : 'text-emerald-700'
                                }`}
                              >
                                ₹{b.totalAmount.toLocaleString('en-IN')}
                              </span>
                              {onViewBill && (
                                <button
                                  type="button"
                                  onClick={() => onViewBill(b)}
                                  className="text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                                >
                                  View
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Modal Action Bar */}
              <div className="border-t border-[#E2E8F0] pt-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-[11px] text-[#64748B]">
                  Extends validity to{' '}
                  <strong className="font-mono text-[#1E293B]">{previewNewExpiry}</strong> and opens
                  official Bill cum Receipt for Print, PDF &amp; WhatsApp.
                </p>

                <div className="flex items-center justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeRenewalModal}
                    className="min-h-[44px] px-4 py-2 bg-white hover:bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmitRenewal}
                    className="min-h-[44px] px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs transition-colors inline-flex items-center space-x-2 cursor-pointer shadow-sm"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying &amp; Issuing Bill...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          Verify Payment &amp; Issue Bill — ₹
                          {Math.max(0, netPayable).toLocaleString('en-IN')}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

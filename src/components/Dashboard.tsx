'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  AppUser,
  BillRecord,
  CustomerBooking,
  Location,
  NamePlateSubscription,
  RevenueStats,
  isAdminRole,
} from '../lib/types';
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Flame,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Send,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';

export type SubscriptionFilterPeriod =
  | 'ALL'
  | 'EXPIRED'
  | '1d'
  | '7d'
  | '15d'
  | '30d'
  | 'TODAY_ALLOTTED'
  | 'TODAY_RENEWED';

type PeriodKey = '1d' | '7d' | '15d' | '30d';

interface DashboardProps {
  bookings: CustomerBooking[];
  bills?: BillRecord[];
  subscriptions: NamePlateSubscription[];
  locations: Location[];
  stats: RevenueStats;
  currentUser?: AppUser;
  setActiveTab: (tab: string) => void;
  onNavigateSubscriptions?: (filter: SubscriptionFilterPeriod) => void;
  onSelectLocationFromDashboard?: (locationId: string) => void;
  onViewBill?: (bill: BillRecord) => void;
  onLogReminder?: (subId: string) => Promise<void>;
  onStartRenewal?: (sub: NamePlateSubscription) => void;
}

const PERIOD_OPTIONS: { key: PeriodKey; label: string; shortLabel: string; days: number }[] = [
  { key: '1d', label: 'Today', shortLabel: 'Today', days: 1 },
  { key: '7d', label: '7 Days', shortLabel: '7d', days: 7 },
  { key: '15d', label: '15 Days', shortLabel: '15d', days: 15 },
  { key: '30d', label: '30 Days', shortLabel: '30d', days: 30 },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getLocalIsoDate(daysOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatWeekday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short' });
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatPaymentShort(method: BillRecord['paymentMethod']): string {
  switch (method) {
    case 'CASH':
      return 'Cash';
    case 'QR_CODE':
      return 'QR';
    case 'ONLINE_UPI':
      return 'UPI';
    case 'WHATSAPP_PAY_LINK':
      return 'WhatsApp Pay';
  }
}

export const Dashboard: React.FC<DashboardProps> = ({
  bookings,
  bills = [],
  subscriptions,
  locations,
  stats,
  currentUser,
  setActiveTab,
  onNavigateSubscriptions,
  onSelectLocationFromDashboard,
  onViewBill,
  onLogReminder,
  onStartRenewal,
}) => {
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);
  const [remindedId, setRemindedId] = useState<string | null>(null);
  const [selectedReceiptBooking, setSelectedReceiptBooking] = useState<CustomerBooking | null>(null);

  const role = currentUser?.role || 'ADMIN';
  const isOwnerOrAdmin = isAdminRole(role);
  const isManager = role === 'MANAGER';
  const isOperator = role === 'OPERATOR';

  const firstName = (currentUser?.displayName || 'Team').split(' ')[0];
  const todayIso = getLocalIsoDate(0);
  const todayReadable = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  const assignedBranch = useMemo(
    () => locations.find((l) => l.id === currentUser?.assignedLocationId) || locations[0],
    [locations, currentUser?.assignedLocationId]
  );

  // Active paid bills (excluding cancelled/void bills)
  const paidBills = useMemo(() => bills.filter((b) => b.status === 'PAID'), [bills]);

  // Period start ISO date
  const selectedPeriodMeta = PERIOD_OPTIONS.find((p) => p.key === period) || PERIOD_OPTIONS[1];
  const periodStartIso = getLocalIsoDate(-(selectedPeriodMeta.days - 1));

  // Filter paid bills & bookings to selected period
  const periodBills = useMemo(
    () => paidBills.filter((b) => b.billDate >= periodStartIso && b.billDate <= todayIso),
    [paidBills, periodStartIso, todayIso]
  );

  const periodBookings = useMemo(
    () => bookings.filter((b) => b.bookingDate >= periodStartIso && b.bookingDate <= todayIso),
    [bookings, periodStartIso, todayIso]
  );

  const todayBills = useMemo(
    () => paidBills.filter((b) => b.billDate === todayIso),
    [paidBills, todayIso]
  );

  const todayBookings = useMemo(
    () => bookings.filter((b) => b.bookingDate === todayIso),
    [bookings, todayIso]
  );

  // Period revenue (uses authoritative server stats when available, falls back to bill sum)
  const serverPeriodRevenue = useMemo(() => {
    if (period === '1d') return stats.todayCollection;
    if (period === '7d') return stats.sevenDaysCollection;
    if (period === '15d') return stats.fifteenDaysCollection;
    return stats.thirtyDaysCollection;
  }, [period, stats]);

  const cashVsDigital = useMemo(() => {
    let cash = 0;
    let digital = 0;
    let renewalBillsCount = 0;
    let bookingBillsCount = 0;

    for (const b of periodBills) {
      if (b.paymentMethod === 'CASH') {
        cash += b.totalAmount;
      } else {
        digital += b.totalAmount;
      }
      if (b.sourceType === 'RENEWAL') renewalBillsCount++;
      else bookingBillsCount++;
    }

    const billSum = cash + digital;
    const total = billSum > 0 ? billSum : serverPeriodRevenue;
    const cashPct = billSum > 0 ? Math.round((cash / billSum) * 100) : 0;
    const digitalPct = billSum > 0 ? 100 - cashPct : 0;

    return {
      total,
      cash,
      digital,
      cashPct,
      digitalPct,
      renewalBillsCount,
      bookingBillsCount,
      totalBillsCount: periodBills.length,
    };
  }, [periodBills, serverPeriodRevenue]);

  // Service mix (Burial vs Cremation) in selected period
  const serviceMix = useMemo(() => {
    let burial = 0;
    let cremation = 0;
    for (const b of periodBookings) {
      if (b.serviceType === 'CREMATION') cremation++;
      else burial++;
    }
    const total = burial + cremation;
    return {
      burial,
      cremation,
      total,
      burialPct: total > 0 ? Math.round((burial / total) * 100) : 0,
      cremationPct: total > 0 ? Math.round((cremation / total) * 100) : 0,
    };
  }, [periodBookings]);

  // Daily trend chart data (7 days when 1d/7d selected, 14 days when 15d/30d selected)
  const chartDays = period === '1d' || period === '7d' ? 7 : 14;
  const dailySeries = useMemo(() => {
    const byDate = new Map<string, { total: number; cash: number; digital: number; count: number }>();
    for (const b of paidBills) {
      const curr = byDate.get(b.billDate) || { total: 0, cash: 0, digital: 0, count: 0 };
      curr.total += b.totalAmount;
      if (b.paymentMethod === 'CASH') curr.cash += b.totalAmount;
      else curr.digital += b.totalAmount;
      curr.count += 1;
      byDate.set(b.billDate, curr);
    }

    const series: {
      date: string;
      label: string;
      weekday: string;
      total: number;
      cash: number;
      digital: number;
      count: number;
      isToday: boolean;
    }[] = [];

    for (let i = chartDays - 1; i >= 0; i--) {
      const iso = getLocalIsoDate(-i);
      const entry = byDate.get(iso) || { total: 0, cash: 0, digital: 0, count: 0 };
      series.push({
        date: iso,
        label: formatShortDay(iso),
        weekday: formatWeekday(iso),
        total: entry.total,
        cash: entry.cash,
        digital: entry.digital,
        count: entry.count,
        isToday: iso === todayIso,
      });
    }
    return series;
  }, [paidBills, chartDays, todayIso]);

  const maxDailyRevenue = useMemo(
    () => Math.max(...dailySeries.map((d) => d.total), 1),
    [dailySeries]
  );

  const activeChartPoint =
    dailySeries.find((d) => d.date === hoveredBarDate) ||
    dailySeries[dailySeries.length - 1];

  // Subscription metrics & urgent renewal attention queue
  const subSummary = useMemo(() => {
    let expired = 0;
    let due7 = 0;
    let due30 = 0;
    let active = 0;
    let allottedToday = 0;
    let renewedToday = 0;

    for (const s of subscriptions) {
      if (s.daysUntilExpiry < 0) expired++;
      else active++;
      if (s.daysUntilExpiry <= 7) due7++;
      if (s.daysUntilExpiry <= 30) due30++;
      if (s.isAllottedToday) allottedToday++;
      if (s.isRenewedToday) renewedToday++;
    }

    // Most urgent subscriptions (expired or expiring within 15 days), sorted soonest first
    const urgentList = [...subscriptions]
      .filter((s) => s.daysUntilExpiry <= 15)
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
      .slice(0, 5);

    return { expired, due7, due30, active, allottedToday, renewedToday, urgentList };
  }, [subscriptions]);

  // Branch performance (Owner/Admin perspective)
  const branchPerformance = useMemo(() => {
    const rows = locations.map((loc) => {
      const locBills = periodBills.filter((b) => b.locationId === loc.id);
      const locSubs = subscriptions.filter((s) => s.locationId === loc.id);
      const revenue = locBills.reduce((sum, b) => sum + b.totalAmount, 0);
      const cash = locBills
        .filter((b) => b.paymentMethod === 'CASH')
        .reduce((sum, b) => sum + b.totalAmount, 0);
      const renewalsDue = locSubs.filter((s) => s.daysUntilExpiry <= 30).length;

      return {
        loc,
        revenue,
        cash,
        digital: revenue - cash,
        billCount: locBills.length,
        renewalsDue,
      };
    });

    rows.sort((a, b) => b.revenue - a.revenue);
    const maxRev = Math.max(...rows.map((r) => r.revenue), 1);
    return rows.map((r) => ({ ...r, sharePct: Math.round((r.revenue / maxRev) * 100) }));
  }, [locations, periodBills, subscriptions]);

  const openSubscriptionsWithFilter = (filter: SubscriptionFilterPeriod) => {
    if (onNavigateSubscriptions) {
      onNavigateSubscriptions(filter);
    } else {
      setActiveTab('subscriptions');
    }
  };

  const handleQuickWhatsapp = (sub: NamePlateSubscription) => {
    setRemindedId(sub.id);
    const digits = sub.whatsappNumber.replace(/[^0-9]/g, '');
    const msg = `Dear ${sub.customerName}, this is a gentle reminder from ${sub.locationName || 'Peaceful Paws Memorial'} that the Name Plate for ${sub.petName} (Tag ${sub.tagSerial}) ${sub.daysUntilExpiry < 0 ? `expired on ${sub.expiryDate}` : `is due for renewal on ${sub.expiryDate}`}. Please reply to renew your memorial plate.`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    if (onLogReminder) {
      void onLogReminder(sub.id);
    }
    setTimeout(() => setRemindedId(null), 3500);
  };

  const handleOpenBookingOrBill = (booking: CustomerBooking) => {
    const matchedBill = bills.find(
      (bill) => bill.bookingId === booking.id || bill.billNumber === booking.receiptNo
    );
    if (matchedBill && onViewBill) {
      onViewBill(matchedBill);
    } else {
      setSelectedReceiptBooking(booking);
    }
  };

  // =========================================================================
  // PERSPECTIVE 1: FRONT-DESK OPERATOR VIEW (Fast, Distraction-Free Counter)
  // =========================================================================
  if (isOperator) {
    const todayCash = todayBills
      .filter((b) => b.paymentMethod === 'CASH')
      .reduce((s, b) => s + b.totalAmount, 0);
    const todayDigital = todayBills
      .filter((b) => b.paymentMethod !== 'CASH')
      .reduce((s, b) => s + b.totalAmount, 0);
    const todayTotal = todayCash + todayDigital;

    return (
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Warm, Clear Front-Desk Hero */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-start space-x-4">
            <div className="w-14 h-14 rounded-2xl bg-white border border-[#E2E8F0] p-2 shadow-2xs shrink-0 flex items-center justify-center">
              <Image
                src="/icons/logo.png"
                alt="Peaceful Paws Logo"
                width={44}
                height={44}
                unoptimized
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-[#64748B]">{todayReadable}</p>
              <h2 className="text-2xl font-bold text-[#1E293B] tracking-tight mt-0.5">
                {getGreeting()}, {firstName}
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                {assignedBranch?.name || 'Front Desk'} • Ready to assist families and issue official receipts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('booking')}
            className="min-h-[52px] px-6 py-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-bold text-sm shadow-sm flex items-center justify-center space-x-2.5 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" />
            <span>New Customer Booking</span>
          </button>
        </div>

        {/* Today's Counter Handover Numbers */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            <span className="text-xs font-medium text-[#64748B]">Bookings Today</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-bold text-[#1E293B] font-mono">
                {todayBookings.length}
              </span>
              <span className="text-xs text-[#64748B]">
                {todayBills.length} bill{todayBills.length === 1 ? '' : 's'} issued
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            <span className="text-xs font-medium text-[#64748B]">Cash Collected Today</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-bold text-[#1E293B] font-mono">
                {formatInr(todayCash)}
              </span>
              <span className="text-xs font-medium text-emerald-700 inline-flex items-center space-x-1">
                <Banknote className="w-3.5 h-3.5" />
                <span>Counter Drawer</span>
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            <span className="text-xs font-medium text-[#64748B]">UPI / Digital Today</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-bold text-[#1E293B] font-mono">
                {formatInr(todayDigital)}
              </span>
              <span className="text-xs font-medium text-[#2563EB] inline-flex items-center space-x-1">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Total {formatInr(todayTotal)}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Today's / Recent Receipts for 1-Tap Reprint or WhatsApp */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#1E293B]">Recent Counter Receipts</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Tap any receipt to reprint or resend on WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('booking')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              + New entry
            </button>
          </div>

          {paidBills.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#475569]">No receipts recorded yet today.</p>
              <button
                type="button"
                onClick={() => setActiveTab('booking')}
                className="px-4 py-2 bg-[#EFF6FF] text-[#2563EB] rounded-xl text-xs font-bold cursor-pointer hover:bg-blue-100"
              >
                Create first booking
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {paidBills.slice(0, 8).map((bill) => (
                <button
                  key={bill.id}
                  type="button"
                  onClick={() => onViewBill && onViewBill(bill)}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#F8FAFC] flex items-center justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-sm text-[#1E293B] truncate">
                        {bill.customerName}
                      </span>
                      <span className="text-xs text-[#64748B]">• {bill.petName}</span>
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5 font-mono">
                      {bill.billNumber} · {bill.billDate} · {formatPaymentShort(bill.paymentMethod)}
                    </div>
                  </div>
                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="font-mono font-bold text-sm text-[#1E293B]">
                      {formatInr(bill.totalAmount)}
                    </span>
                    <span className="text-xs font-semibold text-[#2563EB] hidden sm:inline">
                      Open Receipt →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // PERSPECTIVE 2 & 3: OWNER / ADMIN & BRANCH MANAGER EXECUTIVE DASHBOARD
  // =========================================================================
  const scopeLabel = isOwnerOrAdmin
    ? locations.length === 1
      ? locations[0].name
      : `${locations.length} branches`
    : assignedBranch?.name || 'Your branch';

  return (
    <div className="space-y-6">
      {/* Top Greeting Bar + Unified Period Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] p-1.5 shadow-2xs shrink-0 flex items-center justify-center">
            <Image
              src="/icons/logo.png"
              alt="Peaceful Paws Logo"
              width={40}
              height={40}
              unoptimized
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              {todayReadable} · {scopeLabel}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1E293B] tracking-tight">
              {getGreeting()}, {firstName}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Unified Period Switcher */}
          <div
            className="inline-flex bg-white border border-[#E2E8F0] rounded-xl p-1 shadow-2xs"
            role="tablist"
            aria-label="Dashboard reporting period"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(opt.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1E293B] text-white shadow-2xs'
                      : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('booking')}
            className="min-h-[40px] px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-semibold text-xs transition-colors shadow-2xs inline-flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Booking</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Clean, Restrained Key Numbers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Collected Revenue */}
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-2xl p-5 transition-all hover:shadow-sm cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">
              Collected ({selectedPeriodMeta.label})
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#2563EB] transition-colors" />
          </div>
          <div className="mt-2.5 text-2xl sm:text-[28px] font-bold text-[#1E293B] font-mono tracking-tight">
            {formatInr(cashVsDigital.total)}
          </div>
          <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
            <span>Cash {formatInr(cashVsDigital.cash)}</span>
            <span>Digital {formatInr(cashVsDigital.digital)}</span>
          </div>
        </button>

        {/* KPI 2: Paid Bills & Service Split */}
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-2xl p-5 transition-all hover:shadow-sm cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">
              Bills Issued ({selectedPeriodMeta.label})
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#2563EB] transition-colors" />
          </div>
          <div className="mt-2.5 text-2xl sm:text-[28px] font-bold text-[#1E293B] font-mono tracking-tight">
            {cashVsDigital.totalBillsCount}
          </div>
          <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
            <span>{cashVsDigital.bookingBillsCount} bookings</span>
            <span>{cashVsDigital.renewalBillsCount} renewals</span>
          </div>
        </button>

        {/* KPI 3: Active Name Plates */}
        <button
          type="button"
          onClick={() => openSubscriptionsWithFilter('ALL')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-2xl p-5 transition-all hover:shadow-sm cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Active Name Plates</span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#2563EB] transition-colors" />
          </div>
          <div className="mt-2.5 text-2xl sm:text-[28px] font-bold text-[#1E293B] font-mono tracking-tight">
            {subSummary.active}
          </div>
          <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
            <span>+{subSummary.allottedToday} allotted today</span>
            <span className="text-emerald-700 font-medium">
              {subSummary.renewedToday} renewed today
            </span>
          </div>
        </button>

        {/* KPI 4: Renewals Due */}
        <button
          type="button"
          onClick={() =>
            openSubscriptionsWithFilter(
              subSummary.expired > 0 ? 'EXPIRED' : subSummary.due7 > 0 ? '7d' : '30d'
            )
          }
          className="text-left bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-2xl p-5 transition-all hover:shadow-sm cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Renewals Due (30d)</span>
            {subSummary.expired > 0 ? (
              <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-rose-700">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>{subSummary.expired} overdue</span>
              </span>
            ) : subSummary.due7 > 0 ? (
              <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-amber-700">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>{subSummary.due7} this week</span>
              </span>
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
          </div>
          <div className="mt-2.5 text-2xl sm:text-[28px] font-bold text-[#1E293B] font-mono tracking-tight">
            {subSummary.due30}
          </div>
          <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
            <span>{subSummary.due7} in next 7 days</span>
            <span className="text-[#2563EB] font-medium">Review queue →</span>
          </div>
        </button>
      </div>

      {/* Row 2: Visual Analytics + Actionable Attention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Collections Chart & Payment/Service Mix */}
        <div
          className={`bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5 ${
            isManager ? 'lg:col-span-7 lg:order-2' : 'lg:col-span-7'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#1E293B]">
                Daily Collections ({chartDays} Days)
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Hover or tap any day to inspect cash &amp; digital receipts
              </p>
            </div>

            {activeChartPoint && (
              <div className="text-right">
                <div className="text-xs font-medium text-[#64748B]">
                  {activeChartPoint.isToday ? 'Today' : activeChartPoint.label} ·{' '}
                  {activeChartPoint.count} bill{activeChartPoint.count === 1 ? '' : 's'}
                </div>
                <div className="text-base font-bold font-mono text-[#1E293B]">
                  {formatInr(activeChartPoint.total)}
                </div>
              </div>
            )}
          </div>

          {/* Minimalist Interactive Bar Chart */}
          <div className="pt-2">
            <div className="h-44 flex items-end justify-between gap-1.5 sm:gap-2.5">
              {dailySeries.map((day) => {
                const heightPct =
                  day.total > 0 ? Math.max(Math.round((day.total / maxDailyRevenue) * 100), 8) : 4;
                const isSelected = activeChartPoint?.date === day.date;

                return (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setHoveredBarDate(day.date)}
                    onFocus={() => setHoveredBarDate(day.date)}
                    onClick={() => setHoveredBarDate(day.date)}
                    aria-label={`${day.label}: ${formatInr(day.total)}`}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-2 group cursor-pointer focus:outline-none"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[36px] rounded-t-lg transition-all duration-200 ${
                          day.total === 0
                            ? 'bg-[#E2E8F0]/70'
                            : isSelected
                            ? 'bg-[#2563EB]'
                            : day.isToday
                            ? 'bg-[#3B82F6]/85'
                            : 'bg-[#93C5FD] group-hover:bg-[#3B82F6]'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-medium truncate max-w-full ${
                        isSelected ? 'text-[#1E293B] font-bold' : 'text-[#64748B]'
                      }`}
                    >
                      {chartDays === 7 ? day.weekday : day.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Split & Service Mix Footer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F1F5F9]">
            {/* Cash vs Digital */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#475569]">Payment Split</span>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {cashVsDigital.cashPct}% Cash · {cashVsDigital.digitalPct}% Digital
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden flex">
                {cashVsDigital.cashPct > 0 && (
                  <div
                    style={{ width: `${cashVsDigital.cashPct}%` }}
                    className="h-full bg-emerald-500"
                  />
                )}
                {cashVsDigital.digitalPct > 0 && (
                  <div
                    style={{ width: `${cashVsDigital.digitalPct}%` }}
                    className="h-full bg-[#2563EB]"
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Cash {formatInr(cashVsDigital.cash)}</span>
                </span>
                <span className="inline-flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                  <span>UPI / QR {formatInr(cashVsDigital.digital)}</span>
                </span>
              </div>
            </div>

            {/* Burial vs Cremation Mix */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#475569]">Service Mix</span>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {serviceMix.total} booking{serviceMix.total === 1 ? '' : 's'}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden flex">
                {serviceMix.burialPct > 0 && (
                  <div
                    style={{ width: `${serviceMix.burialPct}%` }}
                    className="h-full bg-slate-700"
                  />
                )}
                {serviceMix.cremationPct > 0 && (
                  <div
                    style={{ width: `${serviceMix.cremationPct}%` }}
                    className="h-full bg-amber-500"
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-slate-700" />
                  <span>Burial ({serviceMix.burial})</span>
                </span>
                <span className="inline-flex items-center space-x-1">
                  <Flame className="w-3 h-3 text-amber-500" />
                  <span>Cremation ({serviceMix.cremation})</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Actionable Renewal Attention Queue (For Manager & Owner) */}
        <div
          className={`bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 flex flex-col justify-between ${
            isManager ? 'lg:col-span-5 lg:order-1' : 'lg:col-span-5'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div>
                <h3 className="text-sm font-bold text-[#1E293B]">Needs Attention</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Overdue &amp; upcoming Name Plate renewals
                </p>
              </div>
              <button
                type="button"
                onClick={() => openSubscriptionsWithFilter('30d')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer shrink-0"
              >
                View all
              </button>
            </div>

            {subSummary.urgentList.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[#1E293B]">All caught up</p>
                <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                  No Name Plates are overdue or expiring in the next 15 days.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9] mt-1">
                {subSummary.urgentList.map((sub) => {
                  const isOverdue = sub.daysUntilExpiry < 0;
                  return (
                    <div
                      key={sub.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-[#1E293B] truncate">
                            {sub.petName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              isOverdue
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {isOverdue
                              ? `${Math.abs(sub.daysUntilExpiry)}d overdue`
                              : sub.daysUntilExpiry === 0
                              ? 'Expires today'
                              : `In ${sub.daysUntilExpiry}d`}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                          {sub.customerName} · <span className="font-mono">{sub.tagSerial}</span>
                        </p>
                      </div>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleQuickWhatsapp(sub)}
                          title="Send WhatsApp renewal reminder"
                          className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] hover:border-blue-300 hover:bg-[#EFF6FF] text-[#475569] hover:text-[#2563EB] text-[11px] font-semibold inline-flex items-center space-x-1 transition-colors cursor-pointer"
                        >
                          {remindedId === sub.id ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span className="hidden sm:inline">
                            {remindedId === sub.id ? 'Sent' : 'Remind'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onStartRenewal
                              ? onStartRenewal(sub)
                              : openSubscriptionsWithFilter(isOverdue ? 'EXPIRED' : '15d')
                          }
                          className="h-8 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#1E293B] text-[#1E293B] hover:text-white border border-[#E2E8F0] text-[11px] font-semibold inline-flex items-center space-x-1 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Renew</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subtle Renewal Window Quick Chips */}
          <div className="pt-4 mt-2 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
            {[
              { id: 'EXPIRED' as SubscriptionFilterPeriod, label: `Overdue (${subSummary.expired})` },
              { id: '7d' as SubscriptionFilterPeriod, label: `Next 7d (${subSummary.due7})` },
              { id: '30d' as SubscriptionFilterPeriod, label: `Next 30d (${subSummary.due30})` },
              {
                id: 'TODAY_RENEWED' as SubscriptionFilterPeriod,
                label: `Renewed Today (${subSummary.renewedToday})`,
              },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => openSubscriptionsWithFilter(chip.id)}
                className="text-[11px] font-medium text-[#475569] hover:text-[#2563EB] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Branch Comparison (Owner/Admin) + Recent Receipts & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {isOwnerOrAdmin && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
              <div>
                <h3 className="text-sm font-bold text-[#1E293B]">Branch Performance</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Collections across branches ({selectedPeriodMeta.label.toLowerCase()})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('branches')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            <div className="space-y-3.5">
              {branchPerformance.map((item) => (
                <button
                  key={item.loc.id}
                  type="button"
                  onClick={() => {
                    if (onSelectLocationFromDashboard) {
                      onSelectLocationFromDashboard(item.loc.id);
                    }
                  }}
                  className="w-full text-left group cursor-pointer space-y-1.5 p-2.5 -mx-2.5 rounded-xl hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-[#1E293B] group-hover:text-[#2563EB] truncate">
                          {item.loc.name}
                        </span>
                        <span className="text-[10px] font-mono text-[#64748B]">
                          {item.loc.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {item.billCount} bill{item.billCount === 1 ? '' : 's'}
                        {item.renewalsDue > 0 ? ` · ${item.renewalsDue} renewals due` : ''}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-xs text-[#1E293B] shrink-0">
                      {formatInr(item.revenue)}
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.revenue > 0 ? Math.max(item.sharePct, 6) : 0}%` }}
                      className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Receipts & Registrations */}
        <div
          className={`bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col ${
            isOwnerOrAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
          }`}
        >
          <div className="px-5 sm:px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#1E293B]">Recent Bills &amp; Bookings</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Click any entry to view, print, or share on WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('bills')}
              className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center space-x-1 cursor-pointer shrink-0"
            >
              <span>All Bills</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {paidBills.length === 0 && bookings.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#475569]">No activity recorded yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('booking')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Create your first customer booking →
              </button>
            </div>
          ) : paidBills.length > 0 ? (
            <div className="divide-y divide-[#F1F5F9]">
              {paidBills.slice(0, 6).map((bill) => (
                <button
                  key={bill.id}
                  type="button"
                  onClick={() => onViewBill && onViewBill(bill)}
                  className="w-full px-5 sm:px-6 py-3.5 text-left hover:bg-[#F8FAFC] flex items-center justify-between gap-4 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        bill.sourceType === 'RENEWAL'
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                      }`}
                    >
                      {bill.sourceType === 'RENEWAL' ? (
                        <Tag className="w-4 h-4" />
                      ) : (
                        <Receipt className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs sm:text-sm font-semibold text-[#1E293B] truncate group-hover:text-[#2563EB]">
                          {bill.customerName}
                        </span>
                        <span className="text-xs text-[#64748B] truncate">
                          · {bill.petName}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64748B] flex flex-wrap items-center gap-x-2 mt-0.5">
                        <span className="font-mono">{bill.billNumber}</span>
                        <span>·</span>
                        <span>
                          {bill.sourceType === 'RENEWAL'
                            ? 'Name Plate Renewal'
                            : bill.serviceType === 'CREMATION'
                            ? 'Cremation'
                            : 'Burial'}
                        </span>
                        <span>·</span>
                        <span>{formatPaymentShort(bill.paymentMethod)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-xs sm:text-sm text-[#1E293B]">
                      {formatInr(bill.totalAmount)}
                    </div>
                    <div className="text-[10px] text-[#64748B] font-mono">{bill.billDate}</div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {bookings.slice(0, 6).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleOpenBookingOrBill(b)}
                  className="w-full px-5 sm:px-6 py-3.5 text-left hover:bg-[#F8FAFC] flex items-center justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[#1E293B] block truncate">
                      {b.customerName} · {b.petName}
                    </span>
                    <span className="text-xs text-[#64748B] font-mono">
                      {b.receiptNo} · {b.serviceType || 'BURIAL'}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-sm text-[#1E293B] shrink-0">
                    {formatInr(b.totalAmount)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fallback Booking Receipt Modal (only if a legacy booking has no linked Bill record) */}
      {selectedReceiptBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-[#1E293B] border border-[#E2E8F0] rounded-3xl max-w-lg w-full p-6 space-y-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setSelectedReceiptBooking(null)}
              aria-label="Close receipt modal"
              className="absolute top-4 right-4 text-[#64748B] hover:text-[#1E293B] p-1.5 rounded-xl hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center border-b border-[#E2E8F0] pb-4">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center p-1.5 mx-auto mb-2.5 shadow-2xs">
                <Image
                  src="/icons/logo.png"
                  alt="Peaceful Paws CRM Logo"
                  width={36}
                  height={36}
                  unoptimized
                  className="w-9 h-9 object-contain"
                />
              </div>
              <h2 className="text-lg font-extrabold text-[#1E293B]">PEACEFUL PAWS MEMORIAL</h2>
              <p className="text-xs text-[#475569] font-semibold">
                {selectedReceiptBooking.locationName}
              </p>
              <div className="mt-2 text-xs font-mono bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] px-3 py-1 rounded-full inline-block font-bold">
                Receipt #{selectedReceiptBooking.receiptNo}
              </div>
            </div>

            <div className="bg-[#F8FAFC] p-4 rounded-2xl text-xs space-y-2.5 border border-[#E2E8F0]">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Customer Name:</span>
                <span className="font-bold text-[#1E293B]">{selectedReceiptBooking.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">WhatsApp Phone:</span>
                <span className="font-mono font-bold text-[#2563EB]">
                  {selectedReceiptBooking.whatsappNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Pet &amp; Service:</span>
                <span className="font-bold text-[#1E293B]">
                  {selectedReceiptBooking.petName} ({selectedReceiptBooking.petType}) •{' '}
                  <span className="font-mono">{selectedReceiptBooking.serviceType || 'BURIAL'}</span>
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                <span className="text-[#64748B] font-semibold">Total Paid:</span>
                <span className="font-extrabold text-emerald-700 font-mono text-sm">
                  {formatInr(selectedReceiptBooking.totalAmount)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[44px] py-3 bg-[#1E293B] hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedReceiptBooking(null);
                  setActiveTab('subscriptions');
                }}
                className="flex-1 min-h-[44px] py-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                View Subscriptions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

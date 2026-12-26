'use client';

import React, { useMemo, useState } from 'react';
import {
  BillRecord,
  CustomerBooking,
  LeadRecord,
  ServiceItem,
  ComboPackage,
  Location,
  AppUser,
  NamePlateSubscription,
  PaymentMethod,
  RenewSubscriptionInput,
  ServiceType,
  isAdminRole,
} from '../lib/types';
import {
  UserPlus,
  Receipt,
  QrCode,
  Printer,
  X,
  ShieldCheck,
  Tag,
  Sparkles,
  Building2,
  HeartHandshake,
  Flame,
  ArrowRight,
  ArrowLeft,
  User,
  Package,
  Check,
  AlertCircle,
  Loader2,
  Calendar,
  RefreshCw,
  RotateCcw,
  Banknote,
  CreditCard,
  MessageSquare,
  Lock,
  FileText,
} from 'lucide-react';
import type { CreateBookingInput } from '../lib/apiClient';

interface CustomerBookingProps {
  onCreateBooking: (
    input: CreateBookingInput
  ) => Promise<{
    booking: CustomerBooking;
    subscription?: NamePlateSubscription;
    bill: BillRecord;
  }>;
  onRenewSubscription?: (subId: string, input: RenewSubscriptionInput) => Promise<void>;
  renewalSubscription?: NamePlateSubscription | null;
  onCancelRenewal?: () => void;
  leadToConvert?: LeadRecord | null;
  onCancelLeadConvert?: () => void;
  onOpenBill?: (bill: BillRecord) => void;
  existingBookings?: CustomerBooking[];
  bills?: BillRecord[];
  setActiveTab: (tab: string) => void;
  services: ServiceItem[];
  combos: ComboPackage[];
  locations: Location[];
  currentUser: AppUser;
}

const DURATION_PRESETS: { months: number; label: string }[] = [
  { months: 6, label: '6 Months' },
  { months: 12, label: '1 Year' },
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
    label: 'Instant Payment QR',
    subtitle: 'Branch UPI QR scan',
    requiresRef: true,
    icon: QrCode,
  },
  {
    id: 'ONLINE_UPI',
    label: 'Online Bank UPI',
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
  if (years > 0 && remMonths === 0) return years === 1 ? '1 Year' : `${years} Years`;
  if (years === 0) return remMonths === 1 ? '1 Month' : `${remMonths} Months`;
  return `${years === 1 ? '1 Year' : `${years} Years`} ${remMonths === 1 ? '1 Month' : `${remMonths} Months`}`;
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

export const CustomerBookingForm: React.FC<CustomerBookingProps> = ({
  onCreateBooking,
  onRenewSubscription,
  renewalSubscription = null,
  onCancelRenewal,
  leadToConvert = null,
  onCancelLeadConvert,
  onOpenBill,
  existingBookings = [],
  bills = [],
  setActiveTab,
  services,
  combos,
  locations,
  currentUser,
}) => {
  const isRenewalMode = Boolean(renewalSubscription);
  const isLeadConvertMode = !isRenewalMode && Boolean(leadToConvert);

  // Look up original booking record when renewing so address, petType, breed & serviceType auto-fill accurately
  const linkedBooking = useMemo(() => {
    if (!renewalSubscription) return undefined;
    return existingBookings.find((b) => b.id === renewalSubscription.bookingId);
  }, [renewalSubscription, existingBookings]);

  const standardAnnualRate = useMemo(() => {
    const activeNP = services.find((s) => s.category === 'NAME_PLATE' && s.active !== false);
    return activeNP?.price ?? 5000;
  }, [services]);

  const [selectedLocationId, setSelectedLocationId] = useState<string>(
    renewalSubscription?.locationId ||
      leadToConvert?.locationId ||
      currentUser.assignedLocationId ||
      locations[0]?.id ||
      'LOC-1'
  );
  const userLocation =
    locations.find((l) => l.id === selectedLocationId) || locations[0];

  const supportedServices = userLocation?.supportedServices || ['BURIAL'];
  const canDoBurial = supportedServices.includes('BURIAL');
  const canDoCremation = supportedServices.includes('CREMATION');
  const canDoBoth = canDoBurial && canDoCremation;

  const initialServiceType: ServiceType =
    linkedBooking?.serviceType ||
    (leadToConvert?.serviceInterest &&
    supportedServices.includes(leadToConvert.serviceInterest)
      ? leadToConvert.serviceInterest
      : canDoBurial
      ? 'BURIAL'
      : 'CREMATION');

  const [serviceType, setServiceType] = useState<ServiceType>(initialServiceType);

  // Cremation-specific Preferences
  const [cremationDisposition, setCremationDisposition] = useState<string>(
    'Ceramic Keepsake Urn (Handover to Family)'
  );
  const [cremationWitness, setCremationWitness] = useState<boolean>(true);

  // Slide Wizard Step State: 1 | 2 | 3 | 4 (Renewal starts cleanly on Slide 3 with Customer & Pet auto-filled!)
  const [currentSlide, setCurrentSlide] = useState<number>(isRenewalMode ? 3 : 1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Customer Form State (Slide 1 — Auto-filled in Renewal or Lead Convert Mode)
  const [customerName, setCustomerName] = useState(
    renewalSubscription?.customerName || leadToConvert?.customerName || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    renewalSubscription?.customerPhone || leadToConvert?.callerPhone || ''
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    renewalSubscription?.whatsappNumber || leadToConvert?.whatsappNumber || ''
  );
  const [address, setAddress] = useState(
    linkedBooking?.address ||
      leadToConvert?.pickupAddress ||
      (isRenewalMode ? userLocation?.address || 'On file with branch' : '')
  );

  // Pet Details State (Slide 2 — Auto-filled in Renewal or Lead Convert Mode)
  const [petName, setPetName] = useState(
    renewalSubscription?.petName || leadToConvert?.petName || ''
  );
  const [petType, setPetType] = useState<'Dog' | 'Cat' | 'Bird' | 'Other'>(
    linkedBooking?.petType || leadToConvert?.petType || 'Dog'
  );
  const [petBreed, setPetBreed] = useState(linkedBooking?.petBreed || '');
  const [petAge, setPetAge] = useState(linkedBooking?.petAge || '');

  // Filter Combos & Standalone Services by selected serviceType
  const availableCombos = combos.filter((c) => {
    if (serviceType === 'BURIAL') return c.category !== 'CREMATION';
    if (serviceType === 'CREMATION') return c.category !== 'BURIAL';
    return true;
  });

  const availableServices = services.filter((s) => {
    if (serviceType === 'BURIAL') return s.category !== 'CREMATION';
    if (serviceType === 'CREMATION') return s.category !== 'BURIAL' && s.category !== 'MAINTENANCE';
    return true;
  });

  // New Booking Package Selection State (Slide 3)
  const [selectionType, setSelectionType] = useState<'COMBO' | 'STANDALONE'>('COMBO');
  const [selectedComboId, setSelectedComboId] = useState(
    availableCombos[0]?.id || combos[0]?.id || ''
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    serviceType === 'BURIAL' ? ['SRV-101', 'SRV-102'] : ['SRV-103', 'SRV-102']
  );

  // Renewal Period & Editable Tariff State (Slide 3 when in Renewal Mode)
  const [durationMonths, setDurationMonths] = useState<number>(12);
  const [isCustomDuration, setIsCustomDuration] = useState<boolean>(false);
  const [customMonthsInput, setCustomMonthsInput] = useState<string>('12');
  const [renewalBilledInput, setRenewalBilledInput] = useState<string>(String(standardAnnualRate));
  const [renewalDiscountInput, setRenewalDiscountInput] = useState<string>('0');

  // Unified Payment Details & Verification State (Slide 4 — Required for BOTH New Bookings & Renewals!)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QR_CODE');
  const [paymentDate, setPaymentDate] = useState<string>(getTodayIsoLocal());
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [paymentVerified, setPaymentVerified] = useState<boolean>(false);

  // Fallback Receipt Modal State
  const [receiptModal, setReceiptModal] = useState<{
    booking: CustomerBooking;
    subscription?: NamePlateSubscription;
    qrDataUrl?: string;
  } | null>(null);

  const handleLocationChange = (newLocId: string) => {
    if (isRenewalMode) return;
    setSelectedLocationId(newLocId);
    const loc = locations.find((l) => l.id === newLocId) || locations[0];
    const locServices = loc?.supportedServices || ['BURIAL'];
    if (!locServices.includes(serviceType)) {
      const fallbackType = locServices[0] || 'BURIAL';
      handleServiceTypeChange(fallbackType);
    }
  };

  const handleServiceTypeChange = (newType: ServiceType) => {
    if (isRenewalMode) return;
    setServiceType(newType);
    const validCombos = combos.filter((c) => {
      if (newType === 'BURIAL') return c.category !== 'CREMATION';
      if (newType === 'CREMATION') return c.category !== 'BURIAL';
      return true;
    });
    if (validCombos.length > 0) {
      setSelectedComboId(validCombos[0].id);
    }
    if (newType === 'BURIAL') {
      setSelectedServiceIds(['SRV-101', 'SRV-102']);
    } else {
      setSelectedServiceIds(['SRV-103', 'SRV-102']);
    }
  };

  const handleSelectPresetMonths = (months: number) => {
    setIsCustomDuration(false);
    setDurationMonths(months);
    setCustomMonthsInput(String(months));
    setRenewalBilledInput(String(Math.round((standardAnnualRate * months) / 12)));
    setValidationError(null);
  };

  const handleCustomMonthsChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setCustomMonthsInput(cleaned);
    const parsed = parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
      setDurationMonths(parsed);
      setRenewalBilledInput(String(Math.round((standardAnnualRate * parsed) / 12)));
    }
    setValidationError(null);
  };

  const selectedCombo =
    availableCombos.find((c) => c.id === selectedComboId) || availableCombos[0];

  // Calculate booking vs renewal totals
  let bookingTotalAmount = 0;
  let hasNamePlate = false;

  if (selectionType === 'COMBO' && selectedCombo) {
    bookingTotalAmount = selectedCombo.comboPrice;
    hasNamePlate = selectedCombo.includesNamePlate;
  } else {
    bookingTotalAmount = selectedServiceIds.reduce((sum, sId) => {
      const s =
        availableServices.find((srv) => srv.id === sId) ||
        services.find((srv) => srv.id === sId);
      return sum + (s ? s.price : 0);
    }, 0);
    hasNamePlate = selectedServiceIds.includes('SRV-102');
  }

  // Renewal live math
  const parsedCustomMonths = isCustomDuration
    ? parseInt(customMonthsInput || '0', 10)
    : durationMonths;
  const validRenewalMonths =
    Number.isFinite(parsedCustomMonths) && parsedCustomMonths >= 1 && parsedCustomMonths <= 120;
  const effectiveRenewalMonths = validRenewalMonths ? parsedCustomMonths : 12;
  const standardProRatedRate = Math.round((standardAnnualRate * effectiveRenewalMonths) / 12);
  const renewalBilledAmount = Math.max(0, parseInt(renewalBilledInput || '0', 10) || 0);
  const renewalDiscountAmount = Math.max(0, parseInt(renewalDiscountInput || '0', 10) || 0);
  const renewalNetPayable = renewalBilledAmount - renewalDiscountAmount;

  const todayIso = getTodayIsoLocal();
  const renewalStartDate = renewalSubscription
    ? renewalSubscription.expiryDate > todayIso
      ? renewalSubscription.expiryDate
      : todayIso
    : todayIso;
  const renewalNewExpiry = renewalSubscription
    ? addMonthsIsoDate(renewalStartDate, effectiveRenewalMonths)
    : '';

  const finalPayableAmount = isRenewalMode ? renewalNetPayable : bookingTotalAmount;

  // Payment verification readiness
  const selectedPaymentMeta =
    PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod) || PAYMENT_OPTIONS[0];
  const needsReference = selectedPaymentMeta.requiresRef;
  const hasValidReference = !needsReference || paymentReference.trim().length >= 4;

  const canIssueBill =
    finalPayableAmount >= 1 &&
    Boolean(paymentDate) &&
    hasValidReference &&
    paymentVerified &&
    !isSubmitting;

  const subscriptionPastBills = useMemo(() => {
    if (!renewalSubscription) return [];
    return bills.filter((b) => b.subscriptionId === renewalSubscription.id);
  }, [bills, renewalSubscription]);

  const toggleServiceId = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Step Validation & Navigation
  const validateAndProceed = (targetSlide: number) => {
    setValidationError(null);

    if (!isRenewalMode) {
      if (currentSlide === 1 && targetSlide > 1) {
        if (!customerName.trim()) {
          setValidationError('Please enter customer full name.');
          return;
        }
        if (!customerPhone.trim()) {
          setValidationError('Please enter a contact phone number.');
          return;
        }
        if (!address.trim()) {
          setValidationError('Please enter customer postal address.');
          return;
        }
      }

      if (currentSlide === 2 && targetSlide > 2) {
        if (!petName.trim()) {
          setValidationError('Please enter pet name.');
          return;
        }
      }

      if (currentSlide === 3 && targetSlide > 3) {
        if (selectionType === 'STANDALONE' && selectedServiceIds.length === 0) {
          setValidationError('Please select at least one service from the list.');
          return;
        }
      }
    } else if (currentSlide === 3 && targetSlide > 3) {
      if (!validRenewalMonths) {
        setValidationError('Please enter a valid renewal period between 1 and 120 months.');
        return;
      }
      if (renewalBilledAmount < 1) {
        setValidationError('Subscription amount must be at least ₹1.');
        return;
      }
      if (renewalDiscountAmount >= renewalBilledAmount) {
        setValidationError('Discount must be less than the subscription amount.');
        return;
      }
    }

    setCurrentSlide(targetSlide);
  };

  const handleNext = () => {
    if (currentSlide < 4) {
      validateAndProceed(currentSlide + 1);
    }
  };

  const handleBack = () => {
    setValidationError(null);
    if (currentSlide > 1) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentSlide !== 4 || isSubmitting) return;

    setValidationError(null);

    // Unified Payment Detail Verification Gate (Required before issuing ANY bill!)
    if (!paymentDate) {
      setValidationError('Please select the payment date.');
      return;
    }
    if (needsReference && paymentReference.trim().length < 4) {
      setValidationError(
        `Transaction Reference / UTR number (min 4 characters) is required for ${selectedPaymentMeta.label}.`
      );
      return;
    }
    if (!paymentVerified) {
      setValidationError(
        'Please confirm the Payment Verification checkbox before issuing the official bill.'
      );
      return;
    }

    // Mode A: Subscription Renewal Billing
    if (isRenewalMode && renewalSubscription) {
      if (!onRenewSubscription) {
        setValidationError('Renewal handler is unavailable.');
        return;
      }
      if (!validRenewalMonths || renewalNetPayable < 1) {
        setCurrentSlide(3);
        setValidationError('Please verify renewal period and payable amount.');
        return;
      }

      setIsSubmitting(true);
      try {
        await onRenewSubscription(renewalSubscription.id, {
          durationMonths: effectiveRenewalMonths,
          billedAmount: renewalBilledAmount,
          discountAmount: renewalDiscountAmount,
          paymentMethod,
          paymentReference: paymentReference.trim(),
          paymentDate,
          paymentVerified: true,
          notes: paymentNotes.trim(),
        });
      } catch (err) {
        setValidationError(
          err instanceof Error
            ? err.message
            : 'Unable to complete renewal bill. Please check payment details.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Mode B: New Customer Registration & Billing
    if (!customerName.trim() || !customerPhone.trim()) {
      setCurrentSlide(1);
      setValidationError('Customer information is incomplete.');
      return;
    }
    if (!petName.trim()) {
      setCurrentSlide(2);
      setValidationError('Pet & registration details are incomplete.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateBookingInput = {
        locationId: userLocation.id,
        serviceType,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        whatsappNumber: (whatsappNumber || customerPhone).trim(),
        address: address.trim(),
        petName: petName.trim(),
        petType,
        petBreed: petBreed.trim(),
        petAge: petAge.trim(),
        ...(serviceType === 'CREMATION'
          ? {
              cremationDisposition,
              cremationWitness,
            }
          : {}),
        selectionType,
        ...(selectionType === 'COMBO'
          ? { selectedComboPackageId: selectedCombo?.id }
          : { selectedServiceIds }),
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paymentDate,
        paymentVerified: true,
        ...(leadToConvert ? { leadId: leadToConvert.id } : {}),
        ...(paymentNotes.trim() ? { notes: paymentNotes.trim() } : {}),
      };

      const created = await onCreateBooking(payload);

      if (onOpenBill && created.bill) {
        onOpenBill(created.bill);
        setCurrentSlide(1);
      } else {
        setReceiptModal({
          booking: created.booking,
          subscription: created.subscription,
          qrDataUrl: created.subscription?.qrCodeUrl,
        });
      }

      // Reset form cleanly for next customer
      setCustomerName('');
      setCustomerPhone('');
      setWhatsappNumber('');
      setAddress('');
      setPetName('');
      setPetBreed('');
      setPetAge('');
      setPaymentReference('');
      setPaymentNotes('');
      setPaymentVerified(false);
      setPaymentDate(getTodayIsoLocal());
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to save booking. Please check your details.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const slides = [
    { number: 1, title: 'Customer Details', short: 'Customer', icon: User },
    {
      number: 2,
      title: isRenewalMode
        ? 'Pet & Name Plate'
        : serviceType === 'BURIAL'
        ? 'Pet Details'
        : 'Pet & Cremation',
      short: isRenewalMode ? 'Pet & Tag' : serviceType === 'BURIAL' ? 'Pet Details' : 'Pet & Memorial',
      icon: isRenewalMode ? Tag : serviceType === 'BURIAL' ? HeartHandshake : Flame,
    },
    {
      number: 3,
      title: isRenewalMode ? 'Renewal Period & Fee' : 'Package Selection',
      short: isRenewalMode ? 'Period & Fee' : 'Packages',
      icon: isRenewalMode ? Calendar : Package,
    },
    { number: 4, title: 'Payment & Issue Bill', short: 'Pay & Bill', icon: Receipt },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Title & Branch Location Header */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div
            className={`w-12 h-12 text-white rounded-xl shadow-xs flex items-center justify-center shrink-0 ${
              isRenewalMode ? 'bg-[#EA580C]' : 'bg-[#2563EB]'
            }`}
          >
            {isRenewalMode ? <RefreshCw className="w-6 h-6" /> : <UserPlus className="w-6 h-6" />}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              {isRenewalMode
                ? 'Name Plate Renewal & Official Billing'
                : 'Customer Registration & Billing Desk'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {isRenewalMode
                ? 'Customer, pet, and Name Plate details are auto-filled. Choose renewal duration, verify payment details, and issue official receipt.'
                : 'Single unified billing desk for customer registration, service selection, mandatory payment verification, and official receipt.'}
            </p>
          </div>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-2.5 rounded-xl text-xs flex items-center space-x-2.5 self-start sm:self-center">
          <Building2 className="w-4 h-4 text-[#2563EB] shrink-0" />
          <div>
            <span className="text-[10px] text-[#64748B] block uppercase font-bold tracking-wider">
              Branch Facility
            </span>
            {isAdminRole(currentUser.role) && !isRenewalMode ? (
              <select
                aria-label="Select Branch Facility"
                value={selectedLocationId}
                onChange={(e) => handleLocationChange(e.target.value)}
                className="font-bold text-[#1E293B] bg-transparent border-0 p-0 pr-2 focus:ring-0 cursor-pointer text-xs"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-bold text-[#1E293B]">{userLocation?.name}</span>
            )}
          </div>
        </div>
      </div>

      {/* Active Renewal Context Banner */}
      {isRenewalMode && renewalSubscription && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <div className="font-extrabold text-amber-950 flex flex-wrap items-center gap-2">
                <span>Renewing Subscription #{renewalSubscription.tagSerial}</span>
                <span className="font-mono text-[10px] bg-white border border-amber-300 text-amber-900 px-2 py-0.5 rounded-full">
                  Current Expiry: {renewalSubscription.expiryDate}
                </span>
              </div>
              <p className="text-amber-900 mt-0.5">
                Auto-filled for <strong>{renewalSubscription.customerName}</strong> (
                {renewalSubscription.whatsappNumber}) · Pet:{' '}
                <strong>{renewalSubscription.petName}</strong>
              </p>
            </div>
          </div>

          {onCancelRenewal && (
            <button
              type="button"
              onClick={onCancelRenewal}
              className="min-h-[38px] px-3.5 py-1.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer shrink-0 self-start sm:self-center"
            >
              <X className="w-3.5 h-3.5" />
              <span>Switch to New Booking</span>
            </button>
          )}
        </div>
      )}

      {/* Active Lead Conversion Context Banner */}
      {isLeadConvertMode && leadToConvert && (
        <div className="bg-[#EFF6FF] border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-extrabold text-[#1E293B] flex flex-wrap items-center gap-2">
              <span>Converting Voice AI / SEO Lead ({leadToConvert.seoSourceLabel})</span>
              <span className="font-mono text-[10px] bg-white border border-blue-200 text-[#2563EB] px-2 py-0.5 rounded-full">
                {leadToConvert.visitMode.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-[#475569] mt-0.5">
              Caller details auto-filled from inbound lead ({leadToConvert.callerPhone}). Once
              payment is verified and the bill is issued, this lead will automatically be marked{' '}
              <strong>BOOKED</strong>.
            </p>
          </div>
          {onCancelLeadConvert && (
            <button
              type="button"
              onClick={onCancelLeadConvert}
              className="min-h-[36px] px-3 py-1.5 bg-white hover:bg-blue-50 text-[#1E293B] border border-blue-200 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer shrink-0 self-start sm:self-center"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Lead</span>
            </button>
          )}
        </div>
      )}

      {/* Slide Progression Indicator / Stepper Header */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3 text-xs">
          <div className="font-bold text-[#1E293B] flex items-center space-x-2">
            <span className="px-2.5 py-0.5 bg-[#EFF6FF] text-[#2563EB] border border-blue-200 rounded-md font-mono text-[11px]">
              Step {currentSlide} of 4
            </span>
            <span className="hidden sm:inline text-[#475569]">
              {slides[currentSlide - 1].title}
            </span>
          </div>
          <span className="text-[#64748B] font-mono font-bold text-xs">
            {currentSlide === 1 ? '25%' : currentSlide === 2 ? '50%' : currentSlide === 3 ? '75%' : '100%'} Completed
          </span>
        </div>

        <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden mb-4">
          <div
            className="h-full bg-[#2563EB] transition-all duration-300 ease-out rounded-full"
            style={{ width: `${(currentSlide / 4) * 100}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {slides.map((s) => {
            const isActive = currentSlide === s.number;
            const isCompleted = currentSlide > s.number || (isRenewalMode && s.number < 3);

            return (
              <button
                key={s.number}
                type="button"
                onClick={() => validateAndProceed(s.number)}
                className={`min-h-[44px] p-2 sm:p-2.5 rounded-xl border text-center transition-all duration-200 flex flex-col sm:flex-row items-center justify-center space-y-1 sm:space-y-0 sm:space-x-2 cursor-pointer ${
                  isActive
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                    : isCompleted
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-blue-200 hover:bg-blue-100/70'
                    : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                    isActive
                      ? 'bg-white text-[#2563EB]'
                      : isCompleted
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {isCompleted && !isActive ? <Check className="w-3 h-3" /> : s.number}
                </div>
                <span className="text-[11px] font-bold truncate max-w-full">
                  <span className="hidden md:inline">{s.title}</span>
                  <span className="md:hidden">{s.short}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Validation Warning Alert */}
      {validationError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-300 text-rose-900 px-4 py-3 rounded-xl text-xs flex items-center space-x-2.5 shadow-2xs"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{validationError}</span>
        </div>
      )}

      {/* Interactive Unified Form Container */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-xs min-h-[380px] flex flex-col justify-between">
          {/* =============================================================== */}
          {/* SLIDE 1: Customer Personal Information & Service Type Selection */}
          {/* =============================================================== */}
          {currentSlide === 1 && (
            <div className="space-y-5">
              <div className="border-b border-[#E2E8F0] pb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                    <User className="w-4 h-4" />
                    <span>Step 1: Customer Details &amp; Service Type</span>
                  </div>
                  <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                    {isRenewalMode
                      ? 'Auto-filled customer details from existing Name Plate record'
                      : 'Select service category and enter customer contact information'}
                  </h3>
                </div>
                {isRenewalMode && (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-bold bg-[#EFF6FF] text-[#2563EB] border border-blue-200 px-2.5 py-1 rounded-full shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>Auto-filled</span>
                  </span>
                )}
              </div>

              {/* Service Type Selection Section */}
              {!isRenewalMode && (canDoBoth ? (
                <div className="space-y-2 bg-[#F8FAFC] border border-[#CBD5E1] p-4 rounded-2xl">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-[#1E293B] uppercase tracking-wider">
                      Select Memorial Service Type *
                    </label>
                    <span className="text-[10px] font-mono font-bold text-[#2563EB] bg-[#EFF6FF] border border-blue-200 px-2 py-0.5 rounded-md">
                      Dual-Facility Branch
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleServiceTypeChange('BURIAL')}
                      className={`p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer flex items-start space-x-3 ${
                        serviceType === 'BURIAL'
                          ? 'bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'bg-white border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                          serviceType === 'BURIAL'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        🪦
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-xs text-[#1E293B]">
                            Ground Burial Service
                          </span>
                          {serviceType === 'BURIAL' && (
                            <span className="text-[10px] font-bold bg-emerald-600 text-white px-1.5 py-0.5 rounded">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                          Grave plot preparation, casket burial, outdoor ceremony, and memorial nameplate.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleServiceTypeChange('CREMATION')}
                      className={`p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer flex items-start space-x-3 ${
                        serviceType === 'CREMATION'
                          ? 'bg-amber-50/90 border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
                          : 'bg-white border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          serviceType === 'CREMATION'
                            ? 'bg-amber-600 text-white'
                            : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        <Flame className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-xs text-[#1E293B]">
                            Dignified Cremation Service
                          </span>
                          {serviceType === 'CREMATION' && (
                            <span className="text-[10px] font-bold bg-amber-600 text-white px-1.5 py-0.5 rounded">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                          Private dignified cremation, family viewing room ceremony, and keepsake ash urn.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-2xl flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2.5">
                    {canDoBurial ? (
                      <>
                        <span className="text-xl">🪦</span>
                        <div>
                          <span className="font-bold text-[#1E293B] block">
                            Facility Type: Ground Burial Only
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            This location exclusively provides ground casket burials.
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                          <Flame className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-[#1E293B] block">
                            Facility Type: Dedicated Crematorium Only
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            This location exclusively provides private cremation &amp; urn services.
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-[#2563EB] bg-[#EFF6FF] border border-blue-200 px-2 py-0.5 rounded-md shrink-0">
                    Location Bound
                  </span>
                </div>
              ))}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="slide-cust-name"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Customer Full Name *
                  </label>
                  <input
                    id="slide-cust-name"
                    type="text"
                    required
                    readOnly={isRenewalMode}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="slide-cust-phone"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Primary Contact Phone *
                  </label>
                  <input
                    id="slide-cust-phone"
                    type="tel"
                    required
                    readOnly={isRenewalMode}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="slide-cust-whatsapp"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    WhatsApp Number (for receipts &amp; reminders)
                  </label>
                  <input
                    id="slide-cust-whatsapp"
                    type="tel"
                    readOnly={isRenewalMode}
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+91 98765 43210 (Defaults to phone if empty)"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="slide-cust-address"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Full Postal Residential Address *
                  </label>
                  <textarea
                    id="slide-cust-address"
                    rows={3}
                    required={!isRenewalMode}
                    readOnly={isRenewalMode}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House/Flat No., Street, Landmark, City, Pincode..."
                    className={`w-full border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* SLIDE 2: Pet Profile & Cremation / Name Plate Info              */}
          {/* =============================================================== */}
          {currentSlide === 2 && (
            <div className="space-y-5">
              <div className="border-b border-[#E2E8F0] pb-3 flex items-center justify-between gap-2">
                <div>
                  <div
                    className={`inline-flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider ${
                      serviceType === 'CREMATION' && !isRenewalMode
                        ? 'text-amber-600'
                        : 'text-[#2563EB]'
                    }`}
                  >
                    {isRenewalMode ? (
                      <Tag className="w-4 h-4" />
                    ) : serviceType === 'CREMATION' ? (
                      <Flame className="w-4 h-4" />
                    ) : (
                      <HeartHandshake className="w-4 h-4" />
                    )}
                    <span>
                      {isRenewalMode
                        ? 'Step 2: Auto-Filled Pet & Name Plate Record'
                        : serviceType === 'CREMATION'
                        ? 'Step 2: Pet Profile & Cremation Arrangements'
                        : 'Step 2: Pet Profile & Burial Record'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                    {isRenewalMode
                      ? 'Verify pet and existing serial tag before selecting renewal period'
                      : serviceType === 'CREMATION'
                      ? 'Record pet details, select memorial keepsake urn, and family attendance preferences'
                      : 'Record pet details for burial registration and name plate allotment'}
                  </h3>
                </div>
                {isRenewalMode && (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-bold bg-[#EFF6FF] text-[#2563EB] border border-blue-200 px-2.5 py-1 rounded-full shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>Auto-filled</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="slide-pet-name"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Pet Name *
                  </label>
                  <input
                    id="slide-pet-name"
                    type="text"
                    required
                    readOnly={isRenewalMode}
                    value={petName}
                    onChange={(e) => setPetName(e.target.value)}
                    placeholder="e.g. Shadow"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="slide-pet-type"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Pet Category *
                  </label>
                  <select
                    id="slide-pet-type"
                    disabled={isRenewalMode}
                    value={petType}
                    onChange={(e) =>
                      setPetType(e.target.value as 'Dog' | 'Cat' | 'Bird' | 'Other')
                    }
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode
                        ? 'bg-slate-100 cursor-not-allowed'
                        : 'bg-[#F8FAFC] focus:bg-white cursor-pointer'
                    }`}
                  >
                    <option value="Dog">Dog</option>
                    <option value="Cat">Cat</option>
                    <option value="Bird">Bird</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="slide-pet-breed"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Pet Breed
                  </label>
                  <input
                    id="slide-pet-breed"
                    type="text"
                    readOnly={isRenewalMode}
                    value={petBreed}
                    onChange={(e) => setPetBreed(e.target.value)}
                    placeholder="e.g. Golden Retriever"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="slide-pet-age"
                    className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                  >
                    Age / Lifespan
                  </label>
                  <input
                    id="slide-pet-age"
                    type="text"
                    readOnly={isRenewalMode}
                    value={petAge}
                    onChange={(e) => setPetAge(e.target.value)}
                    placeholder="e.g. 7 Years"
                    className={`w-full min-h-[44px] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      isRenewalMode ? 'bg-slate-100 cursor-not-allowed' : 'bg-[#F8FAFC] focus:bg-white'
                    }`}
                  />
                </div>
              </div>

              {isRenewalMode && renewalSubscription ? (
                <div className="bg-[#EFF6FF] border border-blue-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                      Name Plate Serial
                    </span>
                    <span className="font-mono font-bold text-[#2563EB]">
                      {renewalSubscription.tagSerial}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                      Current Expiry Date
                    </span>
                    <span className="font-mono font-bold text-[#1E293B]">
                      {renewalSubscription.expiryDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                      Total Paid Till Date
                    </span>
                    <span className="font-mono font-bold text-emerald-700">
                      ₹{renewalSubscription.amountPaid.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ) : serviceType === 'BURIAL' ? (
                <div className="bg-[#EFF6FF]/60 border border-blue-200 p-4 rounded-2xl text-xs text-[#475569] flex items-center space-x-2.5">
                  <Tag className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>
                    Name plate &amp; burial records are tracked directly by pet and customer profile (no physical plot seat selection required).
                  </span>
                </div>
              ) : (
                <div className="bg-amber-50/70 border border-amber-200 p-4 sm:p-5 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1E293B]">
                    <span className="flex items-center space-x-1.5">
                      <Flame className="w-4 h-4 text-amber-600" />
                      <span>Crematorium Memorial Preferences</span>
                    </span>
                    <span className="font-mono text-amber-800 bg-white border border-amber-200 px-2.5 py-0.5 rounded-md text-[11px]">
                      Dedicated Cremation Facility
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="cremation-disposition-select"
                        className="block text-xs font-bold text-[#1E293B] mb-1.5"
                      >
                        Ash Disposition &amp; Memorial Urn *
                      </label>
                      <select
                        id="cremation-disposition-select"
                        value={cremationDisposition}
                        onChange={(e) => setCremationDisposition(e.target.value)}
                        className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-medium text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
                      >
                        <option value="Ceramic Keepsake Urn (Handover to Family)">
                          Ceramic Keepsake Urn (Handover to Family)
                        </option>
                        <option value="Eco-Friendly Biodegradable Urn (Soil / Water Soluble)">
                          Eco-Friendly Biodegradable Urn (Soil / Water Soluble)
                        </option>
                        <option value="Premium Marble Urn with Brass Inlay">
                          Premium Marble Urn with Brass Inlay
                        </option>
                        <option value="Scattering in Memorial Garden (No Urn Retention)">
                          Scattering in Memorial Garden (No Urn Retention)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#1E293B] mb-1.5">
                        Family Viewing &amp; Witness Ceremony *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCremationWitness(true)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                            cremationWitness
                              ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                              : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          ✓ Attended Viewing
                        </button>
                        <button
                          type="button"
                          onClick={() => setCremationWitness(false)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                            !cremationWitness
                              ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                              : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          Direct Unattended
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* SLIDE 3: Package Selection OR Renewal Period & Editable Tariff  */}
          {/* =============================================================== */}
          {currentSlide === 3 &&
            (isRenewalMode && renewalSubscription ? (
              <div className="space-y-5">
                <div className="border-b border-[#E2E8F0] pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                      <Calendar className="w-4 h-4" />
                      <span>Step 3: Renewal Period &amp; Subscription Amount</span>
                    </div>
                    <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                      Choose renewal duration (6 Months to 5 Years or Custom) and confirm billing amount
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#2563EB] bg-[#EFF6FF] border border-blue-200 px-3 py-1 rounded-full">
                    {formatDurationLabel(effectiveRenewalMonths)}
                  </span>
                </div>

                {/* Period Presets */}
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                  <label className="block text-xs font-bold text-[#1E293B]">
                    Select Subscription Period *
                  </label>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {DURATION_PRESETS.map((preset) => {
                      const selected = !isCustomDuration && durationMonths === preset.months;
                      return (
                        <button
                          key={preset.months}
                          type="button"
                          onClick={() => handleSelectPresetMonths(preset.months)}
                          className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            selected
                              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                              : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:border-[#2563EB] hover:bg-[#EFF6FF]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomDuration(true);
                        setCustomMonthsInput(String(durationMonths));
                      }}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        isCustomDuration
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      Custom
                    </button>
                  </div>

                  {isCustomDuration && (
                    <div className="bg-white border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label
                        htmlFor="booking-custom-months"
                        className="text-xs font-bold text-[#1E293B]"
                      >
                        Enter Custom Months (1 – 120):
                      </label>
                      <div className="flex items-center space-x-2">
                        <input
                          id="booking-custom-months"
                          type="number"
                          min={1}
                          max={120}
                          value={customMonthsInput}
                          onChange={(e) => handleCustomMonthsChange(e.target.value)}
                          className="w-24 min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-3 py-1.5 text-sm font-mono font-bold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                        <span className="text-xs text-[#64748B] font-semibold">months</span>
                      </div>
                    </div>
                  )}

                  {/* Validity Preview */}
                  <div className="grid grid-cols-3 gap-2.5 text-center pt-1">
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-2.5">
                      <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                        Current Expiry
                      </span>
                      <span className="font-mono font-bold text-xs text-[#1E293B] mt-0.5 block">
                        {renewalSubscription.expiryDate}
                      </span>
                    </div>
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-2.5">
                      <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                        Extends From
                      </span>
                      <span className="font-mono font-bold text-xs text-[#1E293B] mt-0.5 block">
                        {renewalStartDate}
                      </span>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                        New Expiry Date
                      </span>
                      <span className="font-mono font-extrabold text-xs text-emerald-900 mt-0.5 block">
                        {renewalNewExpiry}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Editable Subscription Fee & Discount */}
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E293B]">
                      Subscription Tariff (Editable)
                    </span>
                    <div className="flex items-center space-x-2 text-[11px]">
                      <span className="text-[#64748B]">
                        Standard ({formatDurationLabel(effectiveRenewalMonths)}):{' '}
                        <strong className="font-mono text-[#1E293B]">
                          ₹{standardProRatedRate.toLocaleString('en-IN')}
                        </strong>
                      </span>
                      {(renewalBilledAmount !== standardProRatedRate ||
                        renewalDiscountAmount > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenewalBilledInput(String(standardProRatedRate));
                            setRenewalDiscountInput('0');
                          }}
                          className="inline-flex items-center space-x-1 text-[#2563EB] font-bold hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="unified-renewal-amount"
                        className="block text-xs font-semibold text-[#1E293B] mb-1"
                      >
                        Subscription Amount (₹) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#64748B]">
                          ₹
                        </span>
                        <input
                          id="unified-renewal-amount"
                          type="number"
                          min={1}
                          max={10000000}
                          required
                          value={renewalBilledInput}
                          onChange={(e) => {
                            setRenewalBilledInput(e.target.value.replace(/[^0-9]/g, ''));
                            setValidationError(null);
                          }}
                          className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl pl-8 pr-3 py-2 text-sm font-mono font-extrabold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="unified-renewal-discount"
                        className="block text-xs font-semibold text-[#1E293B] mb-1"
                      >
                        Discount / Concession (₹)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-600">
                          ₹
                        </span>
                        <input
                          id="unified-renewal-discount"
                          type="number"
                          min={0}
                          max={Math.max(0, renewalBilledAmount - 1)}
                          value={renewalDiscountInput}
                          onChange={(e) => {
                            setRenewalDiscountInput(e.target.value.replace(/[^0-9]/g, ''));
                            setValidationError(null);
                          }}
                          className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl pl-8 pr-3 py-2 text-sm font-mono font-bold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-[#475569] uppercase">
                        Net Payable for {formatDurationLabel(effectiveRenewalMonths)}
                      </span>
                      <div className="text-xs font-semibold text-blue-900 mt-0.5">
                        {numberToIndianWordsClient(Math.max(0, renewalNetPayable))}
                      </div>
                    </div>
                    <div className="text-2xl font-mono font-black text-[#2563EB]">
                      ₹{Math.max(0, renewalNetPayable).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* Linked Past Bills History */}
                {subscriptionPastBills.length > 0 && (
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
                    <span className="text-[11px] font-bold text-[#475569] uppercase tracking-wider flex items-center space-x-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Previous Bills for {renewalSubscription.tagSerial}</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {subscriptionPastBills.slice(0, 4).map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#1E293B] block">
                              {b.billNumber}
                            </span>
                            <span className="text-[10px] text-[#64748B]">
                              {b.billDate} · {b.sourceType}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="font-mono font-bold text-emerald-700">
                              ₹{b.totalAmount.toLocaleString('en-IN')}
                            </span>
                            {onOpenBill && (
                              <button
                                type="button"
                                onClick={() => onOpenBill(b)}
                                className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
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
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#E2E8F0] pb-3 gap-2">
                  <div>
                    <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                      <Package className="w-4 h-4" />
                      <span>Step 3: Service Package &amp; Combo Selection</span>
                    </div>
                    <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                      Choose bundled packages or customized individual services
                    </h3>
                  </div>

                  <div className="flex bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0] self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setSelectionType('COMBO')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        selectionType === 'COMBO'
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[#475569] hover:text-[#1E293B]'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>Admin Combos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectionType('STANDALONE')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        selectionType === 'STANDALONE'
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[#475569] hover:text-[#1E293B]'
                      }`}
                    >
                      Custom Checkboxes
                    </button>
                  </div>
                </div>

                {selectionType === 'COMBO' ? (
                  availableCombos.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {availableCombos.map((combo) => {
                        const isSelected = selectedComboId === combo.id;
                        return (
                          <button
                            key={combo.id}
                            type="button"
                            onClick={() => setSelectedComboId(combo.id)}
                            className={`text-left p-4 rounded-2xl border transition-all duration-200 cursor-pointer shadow-2xs flex flex-col justify-between ${
                              isSelected
                                ? 'bg-[#EFF6FF]/90 border-[#2563EB] ring-2 ring-[#2563EB]/20'
                                : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1.5 mb-2">
                                <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md font-mono">
                                  Save ₹{combo.savings}
                                </span>
                                {combo.includesNamePlate && (
                                  <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md flex items-center space-x-1">
                                    <Tag className="w-3 h-3 text-amber-600" />
                                    <span>Plate Included</span>
                                  </span>
                                )}
                              </div>

                              <h4 className="font-bold text-[#1E293B] text-sm">
                                {combo.packageName}
                              </h4>
                              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                                {combo.description}
                              </p>
                            </div>

                            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between w-full">
                              <div>
                                <span className="text-[10px] text-[#64748B] line-through font-mono">
                                  ₹{combo.totalOriginalPrice.toLocaleString('en-IN')}
                                </span>
                                <div className="text-lg font-extrabold text-[#2563EB] font-mono">
                                  ₹{combo.comboPrice.toLocaleString('en-IN')}
                                </div>
                              </div>
                              <span
                                className={`text-xs font-bold px-3 py-1.5 rounded-lg ${
                                  isSelected
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-[#F1F5F9] text-[#475569]'
                                }`}
                              >
                                {isSelected ? 'Selected' : 'Select'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                      No combo packages found for {serviceType.toLowerCase()} service at this location.
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {availableServices.map((srv) => {
                      const checked = selectedServiceIds.includes(srv.id);
                      return (
                        <label
                          key={srv.id}
                          className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                            checked
                              ? 'bg-[#EFF6FF]/80 border-[#2563EB]'
                              : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center space-x-3 pr-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleServiceId(srv.id)}
                              className="h-4 w-4 accent-[#2563EB] rounded cursor-pointer"
                            />
                            <div>
                              <span className="font-bold text-xs text-[#1E293B] block">
                                {srv.name}
                              </span>
                              <span className="text-[11px] text-[#64748B]">{srv.description}</span>
                            </div>
                          </div>

                          <span className="font-bold text-xs text-[#1E293B] font-mono shrink-0">
                            ₹{srv.price.toLocaleString('en-IN')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

          {/* =============================================================== */}
          {/* SLIDE 4: UNIFIED Payment Details, Verification & Issue Bill     */}
          {/* =============================================================== */}
          {currentSlide === 4 && (
            <div className="space-y-5">
              <div className="border-b border-[#E2E8F0] pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                    <Receipt className="w-4 h-4" />
                    <span>Step 4: Payment Details, Verification &amp; Official Bill</span>
                  </div>
                  <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                    Record and verify payment details before issuing the official Bill cum Receipt
                  </h3>
                </div>
                <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verification Required</span>
                </span>
              </div>

              {/* Order / Renewal Recap Card */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3">
                <span className="text-[11px] font-bold text-[#475569] uppercase tracking-wider block border-b border-[#E2E8F0] pb-2">
                  {isRenewalMode ? 'Renewal Billing Summary:' : 'Registration Billing Summary:'}
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[#64748B] block text-[11px]">Customer &amp; Contact:</span>
                    <strong className="text-[#1E293B] block font-bold">{customerName || '—'}</strong>
                    <span className="text-[#475569] font-mono text-[11px]">
                      {customerPhone || '—'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#64748B] block text-[11px]">
                      {isRenewalMode
                        ? 'Pet & Name Plate Tag:'
                        : serviceType === 'BURIAL'
                        ? 'Pet & Burial Service:'
                        : 'Pet & Memorial Arrangement:'}
                    </span>
                    <strong className="text-[#1E293B] block font-bold">
                      {petName || '—'} ({petType})
                    </strong>
                    {isRenewalMode && renewalSubscription ? (
                      <span className="font-mono font-bold text-[#2563EB] text-[11px]">
                        Tag #{renewalSubscription.tagSerial} · {userLocation?.name}
                      </span>
                    ) : serviceType === 'BURIAL' ? (
                      <span className="font-semibold text-[#2563EB] text-[11px]">
                        Burial Service · {userLocation?.name}
                      </span>
                    ) : (
                      <span className="text-amber-800 text-[11px] font-semibold block">
                        Cremation · {cremationWitness ? 'Attended Viewing' : 'Direct Unattended'}
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-[#64748B] block text-[11px]">
                      {isRenewalMode ? 'Renewal Extension:' : 'Chosen Plan:'}
                    </span>
                    {isRenewalMode ? (
                      <>
                        <strong className="text-[#1E293B] block font-bold">
                          Name Plate Renewal ({formatDurationLabel(effectiveRenewalMonths)})
                        </strong>
                        <span className="text-emerald-700 font-mono font-bold text-[11px]">
                          Valid till {renewalNewExpiry}
                        </span>
                      </>
                    ) : (
                      <>
                        <strong className="text-[#1E293B] block font-bold">
                          {selectionType === 'COMBO'
                            ? selectedCombo?.packageName
                            : `${selectedServiceIds.length} Services Selected`}
                        </strong>
                        <span className="text-emerald-700 font-bold text-[11px]">
                          {hasNamePlate ? '✓ Includes 1-Yr Name Plate' : 'No Name Plate'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Payment Method Selector + Payment Gateway Ready Banner */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-[#1E293B] uppercase tracking-wider">
                    1. Select Payment Mode *
                  </label>
                  <span className="inline-flex items-center space-x-1 text-[10px] font-semibold text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-full">
                    <Sparkles className="w-3 h-3 text-[#2563EB]" />
                    <span>Online Payment Gateway Integration Ready</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {PAYMENT_OPTIONS.map((opt) => {
                    const MethodIcon = opt.icon;
                    const isSelected = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(opt.id);
                          setValidationError(null);
                        }}
                        className={`min-h-[72px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB] shadow-2xs'
                            : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <MethodIcon
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-[#2563EB]' : 'text-[#64748B]'
                            }`}
                          />
                          <span
                            className={`text-xs font-bold ${
                              isSelected ? 'text-[#2563EB]' : 'text-[#1E293B]'
                            }`}
                          >
                            {opt.label}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#64748B] mt-1 block">
                          {opt.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mandatory Payment Detail Fields */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E293B] uppercase tracking-wider">
                    2. Enter Payment Details *
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    Recorded on official Bill &amp; Accounting Register
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="billing-payment-date"
                      className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                    >
                      Payment / Bill Date *
                    </label>
                    <input
                      id="billing-payment-date"
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs font-mono font-bold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="billing-payment-ref"
                        className="text-xs font-semibold text-[#1E293B]"
                      >
                        {needsReference
                          ? 'UPI UTR / Transaction Reference ID'
                          : 'Cash Slip / Counter Reference'}
                        {needsReference && <span className="text-rose-600 ml-0.5">*</span>}
                      </label>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          needsReference
                            ? hasValidReference
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {needsReference ? 'Required' : 'Optional'}
                      </span>
                    </div>
                    <input
                      id="billing-payment-ref"
                      type="text"
                      maxLength={120}
                      required={needsReference}
                      value={paymentReference}
                      onChange={(e) => {
                        setPaymentReference(e.target.value);
                        setValidationError(null);
                      }}
                      placeholder={
                        needsReference
                          ? 'Enter 12-digit UTR / UPI Ref / Gateway Txn ID'
                          : 'e.g. Cash Drawer Entry #14 (Optional)'
                      }
                      className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 py-2 text-xs font-mono font-semibold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                        needsReference && paymentReference.length > 0 && !hasValidReference
                          ? 'border-rose-400'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="billing-payment-notes"
                      className="block text-xs font-semibold text-[#1E293B] mb-1.5"
                    >
                      Payment Remarks / Payer Notes{' '}
                      <span className="font-normal text-[#64748B]">(Optional)</span>
                    </label>
                    <input
                      id="billing-payment-notes"
                      type="text"
                      maxLength={400}
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                      placeholder={
                        isRenewalMode
                          ? 'e.g. Paid via owner GPay / Multi-year concession approved'
                          : 'e.g. Paid at reception desk by family member'
                      }
                      className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-xs text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Mandatory Verification Checkbox */}
                <label
                  htmlFor="billing-payment-verified"
                  className={`flex items-start space-x-2.5 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentVerified
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-amber-50/80 border-amber-300 text-amber-950'
                  }`}
                >
                  <input
                    id="billing-payment-verified"
                    type="checkbox"
                    checked={paymentVerified}
                    onChange={(e) => {
                      setPaymentVerified(e.target.checked);
                      setValidationError(null);
                    }}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-semibold leading-relaxed">
                    I verify that{' '}
                    <strong className="font-mono">
                      ₹{Math.max(0, finalPayableAmount).toLocaleString('en-IN')}
                    </strong>{' '}
                    has been received via <strong>{selectedPaymentMeta.label}</strong>
                    {paymentReference.trim() ? (
                      <>
                        {' '}
                        (Ref: <span className="font-mono">{paymentReference.trim()}</span>)
                      </>
                    ) : null}
                    , and authorize issuing the official Bill cum Receipt.
                  </span>
                </label>
              </div>

              {/* Total Summary */}
              <div className="bg-[#EFF6FF] border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-[#475569] font-bold uppercase tracking-wider block">
                    Total Payable Amount
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#2563EB] font-mono">
                    ₹{Math.max(0, finalPayableAmount).toLocaleString('en-IN')}
                  </div>
                  <span className="text-[11px] font-semibold text-blue-900 block mt-0.5">
                    {numberToIndianWordsClient(Math.max(0, finalPayableAmount))}
                  </span>
                </div>
                <div className="sm:text-right text-xs text-[#475569]">
                  <span>
                    Branch: <strong>{userLocation?.name}</strong>
                  </span>
                  {isRenewalMode && renewalDiscountAmount > 0 && (
                    <span className="block text-[11px] text-emerald-700 font-semibold mt-0.5">
                      Includes ₹{renewalDiscountAmount.toLocaleString('en-IN')} renewal discount
                    </span>
                  )}
                  <span className="block text-[11px] text-[#64748B] mt-0.5">
                    {canIssueBill
                      ? 'Payment verified — ready to issue official bill'
                      : 'Complete payment details & verification to issue bill'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Slide Navigation Buttons Footer */}
          <div className="border-t border-[#E2E8F0] pt-6 mt-6 flex items-center justify-between gap-3">
            <div>
              {currentSlide > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="min-h-[44px] px-5 py-2.5 bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#1E293B] border border-[#CBD5E1] rounded-xl font-bold text-xs transition-all duration-200 shadow-2xs flex items-center space-x-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Previous Step</span>
                </button>
              )}
            </div>

            <div>
              {currentSlide < 4 ? (
                <button
                  key={`continue-slide-btn-${currentSlide}`}
                  type="button"
                  onClick={handleNext}
                  className="min-h-[44px] px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold text-xs transition-all duration-200 shadow-xs flex items-center space-x-2 cursor-pointer"
                >
                  <span>
                    {currentSlide === 3 ? 'Proceed to Payment & Billing' : `Continue to Step ${currentSlide + 1}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  key="submit-booking-btn"
                  type="submit"
                  disabled={!canIssueBill}
                  className="min-h-[46px] px-7 py-3 bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl transition-all duration-200 shadow-md flex items-center justify-center space-x-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Verifying &amp; Issuing Official Bill...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5" />
                      <span>
                        {isRenewalMode
                          ? `Verify Payment & Issue Renewal Bill — ₹${Math.max(0, finalPayableAmount).toLocaleString('en-IN')}`
                          : `Verify Payment & Issue Bill — ₹${Math.max(0, finalPayableAmount).toLocaleString('en-IN')}`}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Fallback Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-[#1E293B] border border-[#E2E8F0] rounded-3xl max-w-lg w-full p-6 space-y-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => {
                setReceiptModal(null);
                setCurrentSlide(1);
              }}
              aria-label="Close invoice modal"
              className="absolute top-4 right-4 text-[#64748B] hover:text-[#1E293B] p-1.5 rounded-xl hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center border-b border-[#E2E8F0] pb-4">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-2.5">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-extrabold text-[#1E293B]">PEACEFUL PAWS MEMORIAL</h2>
              <p className="text-xs text-[#475569] font-semibold">
                {receiptModal.booking.locationName}
              </p>
              <div className="mt-2 text-xs font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full inline-block font-bold">
                Receipt #{receiptModal.booking.receiptNo}
              </div>
            </div>

            <div className="bg-[#F8FAFC] p-4 rounded-2xl text-xs space-y-2.5 border border-[#E2E8F0]">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Customer:</span>
                <span className="font-bold text-[#1E293B]">
                  {receiptModal.booking.customerName} ({receiptModal.booking.whatsappNumber})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Pet &amp; Service:</span>
                <span className="font-bold text-[#1E293B]">
                  {receiptModal.booking.petName} ({receiptModal.booking.petType}) •{' '}
                  {receiptModal.booking.serviceType === 'CREMATION'
                    ? 'Cremation'
                    : 'Burial Service'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Payment Method:</span>
                <span className="font-mono font-bold text-[#2563EB]">
                  {receiptModal.booking.paymentMethod}
                </span>
              </div>
            </div>

            {receiptModal.subscription && receiptModal.qrDataUrl && (
              <div className="bg-[#EFF6FF] border border-blue-200 rounded-2xl p-4 flex items-center space-x-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={receiptModal.qrDataUrl}
                  alt="Name Plate Serial Tag QR Code"
                  className="w-24 h-24 rounded-xl border border-blue-200 bg-white p-1 shrink-0"
                />
                <div className="text-xs space-y-1">
                  <span className="font-bold text-[#1E293B] flex items-center space-x-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                    <span className="font-mono">Tag #{receiptModal.subscription.tagSerial}</span>
                  </span>
                  <p className="text-[#475569] text-[11px] leading-relaxed">
                    Tamper-evident QR serial tag assigned. Valid for 1 year.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[44px] py-3 bg-[#1E293B] hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setReceiptModal(null);
                  setCurrentSlide(1);
                  if (currentUser.role !== 'OPERATOR') {
                    setActiveTab('subscriptions');
                  }
                }}
                className="flex-1 min-h-[44px] py-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                {currentUser.role === 'OPERATOR'
                  ? 'Start Another Booking'
                  : 'View Name Plate Subscriptions'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

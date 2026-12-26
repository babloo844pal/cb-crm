'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ambulance,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Headphones,
  Loader2,
  MapPin,
  PhoneCall,
  PhoneForwarded,
  Plus,
  Receipt,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppUser,
  LeadRecord,
  LeadStatus,
  LeadVisitMode,
  Location,
  SeoNumberRecord,
  ServiceItem,
  ServiceType,
  VoiceRoutingMode,
} from '../lib/types';
import { isAdminRole } from '../lib/types';

interface VoiceLeadsHubProps {
  currentUser: AppUser;
  locations: Location[];
  services: ServiceItem[];
  seoNumbers: SeoNumberRecord[];
  leads: LeadRecord[];
  onConvertLeadToBooking: (lead: LeadRecord) => void;
  onCreateLead: (input: {
    locationId?: string;
    seoNumberId?: string;
    callerPhone: string;
    customerName?: string;
    petName?: string;
    petType?: 'Dog' | 'Cat' | 'Bird' | 'Other';
    serviceInterest?: ServiceType;
    visitMode?: LeadVisitMode;
    languageDetected?: string;
    quotedAmount?: number;
    pickupAddress?: string;
    pickupMapUrl?: string;
    notes?: string;
  }) => Promise<void>;
  onSimulateWebhook: (input: {
    eventType:
      | 'CALL_STARTED'
      | 'CALL_COMPLETED'
      | 'HUMAN_ESCALATED'
      | 'AMBULANCE_PIN_RECEIVED'
      | 'WHATSAPP_SENT';
    callerPhone: string;
    dialedNumber?: string;
    locationId?: string;
    customerName?: string;
    petName?: string;
    petType?: 'Dog' | 'Cat' | 'Bird' | 'Other';
    serviceInterest?: ServiceType;
    visitMode?: LeadVisitMode;
    languageDetected?: string;
    quotedAmount?: number;
    pickupAddress?: string;
    pickupLatitude?: number;
    pickupLongitude?: number;
    durationSeconds?: number;
    sentiment?: 'CALM' | 'DISTRESSED' | 'DISSATISFIED';
    escalatedToHuman?: boolean;
    escalationReason?: string;
    aiSummary?: string;
    transcript?: string;
  }) => Promise<void>;
  onUpdateLead: (
    id: string,
    input: {
      status?: LeadStatus;
      markSitePinSent?: boolean;
      markAmbulanceDispatched?: boolean;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateSeoNumber: (input: {
    label: string;
    seoSource: string;
    publishedPhone: string;
    virtualDid?: string;
    locationId: string;
    siteMapUrl?: string;
    managerEscalationPhone: string;
    ambulanceDispatchPhone?: string;
    voiceMode?: VoiceRoutingMode;
    active?: boolean;
  }) => Promise<void>;
  onUpdateSeoNumber: (
    id: string,
    input: {
      label?: string;
      seoSource?: string;
      publishedPhone?: string;
      virtualDid?: string | null;
      locationId?: string;
      siteMapUrl?: string | null;
      managerEscalationPhone?: string;
      ambulanceDispatchPhone?: string | null;
      voiceMode?: VoiceRoutingMode;
      active?: boolean;
    }
  ) => Promise<void>;
  onDeleteSeoNumber: (id: string) => Promise<void>;
}

type HubSubTab = 'INBOX' | 'SEO_CONFIG';
type LeadFilter = 'ALL' | 'ESCALATED' | 'AMBULANCE' | 'OPEN' | 'BOOKED' | 'LOST';

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatVoiceModeLabel(mode: VoiceRoutingMode): string {
  switch (mode) {
    case 'OWNER_GREETING_WHATSAPP':
      return 'Mode 1: Owner Voice + WhatsApp AI';
    case 'AI_VOICE_HYBRID':
      return 'Mode 2: Hinglish AI Voice + WhatsApp';
    case 'DIRECT_MANAGER':
      return 'Direct to Branch Manager';
  }
}

export const VoiceLeadsHub: React.FC<VoiceLeadsHubProps> = ({
  currentUser,
  locations,
  services,
  seoNumbers,
  leads,
  onConvertLeadToBooking,
  onCreateLead,
  onSimulateWebhook,
  onUpdateLead,
  onCreateSeoNumber,
  onUpdateSeoNumber,
  onDeleteSeoNumber,
}) => {
  const isAdmin = isAdminRole(currentUser.role);
  const [subTab, setSubTab] = useState<HubSubTab>('INBOX');
  const [statusFilter, setStatusFilter] = useState<LeadFilter>('ALL');
  const [seoFilter, setSeoFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  // Manual Lead / AI Call Simulator Modal
  const [modalMode, setModalMode] = useState<'NONE' | 'MANUAL' | 'SIMULATE'>('NONE');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [simSeoId, setSimSeoId] = useState<string>(seoNumbers[0]?.id || '');
  const [simCallerPhone, setSimCallerPhone] = useState<string>('+91 98112 44556');
  const [simCustomerName, setSimCustomerName] = useState<string>('Rohan Malhotra');
  const [simPetName, setSimPetName] = useState<string>('Bruno');
  const [simPetType, setSimPetType] = useState<'Dog' | 'Cat' | 'Bird' | 'Other'>('Dog');
  const [simServiceInterest, setSimServiceInterest] = useState<ServiceType>('CREMATION');
  const [simVisitMode, setSimVisitMode] = useState<LeadVisitMode>('AMBULANCE_REQUIRED');
  const [simScenario, setSimScenario] = useState<'SELF_VISIT' | 'AMBULANCE' | 'ESCALATED'>('AMBULANCE');
  const [simPickupAddress, setSimPickupAddress] = useState<string>(
    'C-42, Greater Kailash Part 1, South Delhi'
  );
  const [simNotes, setSimNotes] = useState<string>('');

  // SEO Number Add/Edit Form Modal
  const [seoModalOpen, setSeoModalOpen] = useState(false);
  const [editingSeo, setEditingSeo] = useState<SeoNumberRecord | null>(null);
  const [seoLabel, setSeoLabel] = useState('');
  const [seoSource, setSeoSource] = useState('');
  const [seoPublishedPhone, setSeoPublishedPhone] = useState('');
  const [seoVirtualDid, setSeoVirtualDid] = useState('');
  const [seoLocationId, setSeoLocationId] = useState(locations[0]?.id || '');
  const [seoSiteMapUrl, setSeoSiteMapUrl] = useState('');
  const [seoManagerPhone, setSeoManagerPhone] = useState('');
  const [seoAmbulancePhone, setSeoAmbulancePhone] = useState('');
  const [seoVoiceMode, setSeoVoiceMode] = useState<VoiceRoutingMode>('OWNER_GREETING_WHATSAPP');
  const [seoSaving, setSeoSaving] = useState(false);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 4000);
  };

  const seoById = useMemo(
    () => new Map(seoNumbers.map((s) => [s.id, s])),
    [seoNumbers]
  );

  // KPI metrics
  const kpis = useMemo(() => {
    let escalated = 0;
    let ambulance = 0;
    let booked = 0;
    let open = 0;
    for (const l of leads) {
      if (l.status === 'BOOKED') booked++;
      else if (l.status !== 'LOST') open++;
      if (l.status === 'ESCALATED' || (l.escalatedToHuman && l.status !== 'BOOKED' && l.status !== 'LOST')) {
        escalated++;
      }
      if (l.visitMode === 'AMBULANCE_REQUIRED' && l.status !== 'BOOKED' && l.status !== 'LOST') {
        ambulance++;
      }
    }
    const conversionPct = leads.length > 0 ? Math.round((booked / leads.length) * 100) : 0;
    return { total: leads.length, escalated, ambulance, booked, open, conversionPct };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return leads.filter((l) => {
      if (seoFilter !== 'ALL' && l.seoNumberId !== seoFilter) return false;
      if (statusFilter === 'ESCALATED' && l.status !== 'ESCALATED' && !l.escalatedToHuman) {
        return false;
      }
      if (statusFilter === 'AMBULANCE' && l.visitMode !== 'AMBULANCE_REQUIRED') return false;
      if (statusFilter === 'OPEN' && (l.status === 'BOOKED' || l.status === 'LOST')) return false;
      if (statusFilter === 'BOOKED' && l.status !== 'BOOKED') return false;
      if (statusFilter === 'LOST' && l.status !== 'LOST') return false;

      if (!q) return true;
      return (
        l.callerPhone.toLowerCase().includes(q) ||
        (l.customerName || '').toLowerCase().includes(q) ||
        (l.petName || '').toLowerCase().includes(q) ||
        l.seoSourceLabel.toLowerCase().includes(q) ||
        (l.aiSummary || '').toLowerCase().includes(q) ||
        (l.pickupAddress || '').toLowerCase().includes(q)
      );
    });
  }, [leads, statusFilter, seoFilter, searchTerm]);

  const handleSendSitePinWhatsapp = async (lead: LeadRecord) => {
    const seo = lead.seoNumberId ? seoById.get(lead.seoNumberId) : undefined;
    const loc = locations.find((l) => l.id === lead.locationId);
    const digits = lead.whatsappNumber.replace(/[^0-9]/g, '');

    const cremationSrv = services.find((s) => s.category === 'CREMATION' && s.active !== false);
    const burialSrv = services.find((s) => s.category === 'BURIAL' && s.active !== false);

    const lines = [
      `Namaste ${lead.customerName || 'Ji'} 🙏`,
      `Respectfully Pet Cremation (${lead.locationName}) se baat karne ke liye dhanyavaad. Hum aapke dukh mein aapke saath hain.`,
      '',
      `📍 *Site Location:* ${seo?.siteMapUrl || loc?.address || lead.locationName}`,
      loc?.address ? `Address: ${loc.address}` : '',
      '',
      '💰 *Service Rates:*',
      burialSrv ? `• Burial Service: ₹${burialSrv.price.toLocaleString('en-IN')}` : '',
      cremationSrv ? `• Cremation & Urn: ₹${cremationSrv.price.toLocaleString('en-IN')}` : '',
      '',
      '🚑 Agar aapko *Pet Ambulance* chahiye, toh kripya apni live location yahan share karein.',
    ].filter(Boolean);

    window.open(
      `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer'
    );

    setBusyLeadId(lead.id);
    try {
      await onUpdateLead(lead.id, { markSitePinSent: true });
      showToast(`Site location pin & tariff sent to ${lead.customerName || lead.callerPhone}`);
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleDispatchAmbulanceWhatsapp = async (lead: LeadRecord) => {
    const seo = lead.seoNumberId ? seoById.get(lead.seoNumberId) : undefined;
    const targetDispatchPhone =
      seo?.ambulanceDispatchPhone || seo?.managerEscalationPhone || lead.dialedNumber || '';
    const digits = targetDispatchPhone.replace(/[^0-9]/g, '');

    const msg = [
      `🚑 *PET AMBULANCE DISPATCH — ${lead.locationName}*`,
      `Customer: ${lead.customerName || 'Pet Parent'}`,
      `Phone: ${lead.callerPhone}`,
      `Pet: ${lead.petName || 'Pet'} (${lead.petType || 'Dog'})`,
      `Service: ${lead.serviceInterest || 'CREMATION'}`,
      lead.pickupAddress ? `Address: ${lead.pickupAddress}` : '',
      lead.pickupMapUrl ? `GPS Pin: ${lead.pickupMapUrl}` : 'Ask customer for live WhatsApp pin',
    ]
      .filter(Boolean)
      .join('\n');

    if (digits) {
      window.open(
        `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`,
        '_blank',
        'noopener,noreferrer'
      );
    }

    setBusyLeadId(lead.id);
    try {
      await onUpdateLead(lead.id, { markAmbulanceDispatched: true });
      showToast(`Ambulance dispatch alert sent for ${lead.customerName || lead.callerPhone}`);
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleOpenManualOrSim = (mode: 'MANUAL' | 'SIMULATE') => {
    setModalMode(mode);
    setFormError(null);
    setSimSeoId(seoNumbers[0]?.id || '');
    if (mode === 'MANUAL') {
      setSimCallerPhone('');
      setSimCustomerName('');
      setSimPetName('');
      setSimPickupAddress('');
      setSimVisitMode('SELF_VISIT');
      setSimNotes('');
    } else {
      setSimCallerPhone('+91 98112 44556');
      setSimCustomerName('Rohan Malhotra');
      setSimPetName('Bruno');
      setSimPetType('Dog');
      setSimServiceInterest('CREMATION');
      setSimScenario('AMBULANCE');
      setSimPickupAddress('C-42, Greater Kailash Part 1, South Delhi');
    }
  };

  const handleSubmitLeadModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    setFormError(null);
    setFormSubmitting(true);

    try {
      const selectedSeo = seoNumbers.find((s) => s.id === simSeoId);
      const cremationSrv = services.find((s) => s.category === 'CREMATION' && s.active !== false);
      const burialSrv = services.find((s) => s.category === 'BURIAL' && s.active !== false);
      const quoted =
        simServiceInterest === 'CREMATION'
          ? cremationSrv?.price ?? 9500
          : burialSrv?.price ?? 8000;

      if (modalMode === 'MANUAL') {
        await onCreateLead({
          locationId: selectedSeo?.locationId || locations[0]?.id,
          seoNumberId: selectedSeo?.id,
          callerPhone: simCallerPhone.trim(),
          customerName: simCustomerName.trim(),
          petName: simPetName.trim(),
          petType: simPetType,
          serviceInterest: simServiceInterest,
          visitMode: simVisitMode,
          quotedAmount: quoted,
          pickupAddress: simPickupAddress.trim(),
          notes: simNotes.trim(),
        });
        showToast('Lead added to inbox.');
      } else {
        const isEsc = simScenario === 'ESCALATED';
        const isAmb = simScenario === 'AMBULANCE';
        await onSimulateWebhook({
          eventType: isEsc
            ? 'HUMAN_ESCALATED'
            : isAmb
            ? 'AMBULANCE_PIN_RECEIVED'
            : 'CALL_COMPLETED',
          callerPhone: simCallerPhone.trim(),
          dialedNumber: selectedSeo?.publishedPhone,
          locationId: selectedSeo?.locationId || locations[0]?.id,
          customerName: simCustomerName.trim(),
          petName: simPetName.trim(),
          petType: simPetType,
          serviceInterest: simServiceInterest,
          visitMode: isAmb ? 'AMBULANCE_REQUIRED' : 'SELF_VISIT',
          languageDetected: 'Hinglish',
          quotedAmount: quoted,
          pickupAddress: isAmb ? simPickupAddress.trim() : undefined,
          pickupLatitude: isAmb ? 28.5494 : undefined,
          pickupLongitude: isAmb ? 77.2426 : undefined,
          durationSeconds: isEsc ? 58 : 72,
          sentiment: isEsc ? 'DISSATISFIED' : 'DISTRESSED',
          escalatedToHuman: isEsc,
          escalationReason: isEsc
            ? 'Caller requested direct discussion with Branch Manager for custom ceremony timing'
            : undefined,
          aiSummary: isAmb
            ? `Caller called on ${selectedSeo?.label || 'SEO Line'} in Hinglish asking for ${simServiceInterest.toLowerCase()} for ${simPetName} (${simPetType}). Quoted ₹${quoted.toLocaleString('en-IN')}. Customer needs Pet Ambulance and shared WhatsApp GPS pin.`
            : isEsc
            ? `Caller asked for Branch Manager regarding ${simServiceInterest.toLowerCase()} for ${simPetName}. Warm transfer triggered with full brief.`
            : `Caller inquired about ${simServiceInterest.toLowerCase()} for ${simPetName}. Quoted ₹${quoted.toLocaleString('en-IN')}. Customer confirmed self-visit; branch Google Maps site pin sent on WhatsApp.`,
          transcript: isAmb
            ? `AI (Owner Voice): Namaste, Respectfully Pet Cremation mein aapka swagat hai.\nCaller: Bhaiya mera dog ${simPetName} expire ho gaya hai, ambulance bhej sakte ho?\nAI: Main aapke dukh ko samajhta hoon. ${simServiceInterest} charge ₹${quoted.toLocaleString('en-IN')} hai. Maine aapko WhatsApp bhej diya hai, kripya apni live location share kar dijiye, hamari ambulance team turant call karegi.`
            : `AI (Owner Voice): Namaste, main aapki kaise madad kar sakta hoon?\nCaller: Cremation ke charges aur location chahiye thi.\nAI: Ji bilkul, standard service ₹${quoted.toLocaleString('en-IN')} se start hai. Maine aapke WhatsApp par exact Google Maps location pin aur full price list bhej di hai.`,
        });
        showToast('Simulated Voice AI webhook synced into Leads Inbox!');
      }

      setModalMode('NONE');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save lead.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // SEO Number Modal helpers
  const openSeoModal = (existing?: SeoNumberRecord) => {
    setFormError(null);
    if (existing) {
      setEditingSeo(existing);
      setSeoLabel(existing.label);
      setSeoSource(existing.seoSource);
      setSeoPublishedPhone(existing.publishedPhone);
      setSeoVirtualDid(existing.virtualDid || '');
      setSeoLocationId(existing.locationId);
      setSeoSiteMapUrl(existing.siteMapUrl || '');
      setSeoManagerPhone(existing.managerEscalationPhone);
      setSeoAmbulancePhone(existing.ambulanceDispatchPhone || '');
      setSeoVoiceMode(existing.voiceMode);
    } else {
      setEditingSeo(null);
      setSeoLabel('');
      setSeoSource('Google Business Profile');
      setSeoPublishedPhone('');
      setSeoVirtualDid('');
      setSeoLocationId(locations[0]?.id || '');
      setSeoSiteMapUrl('');
      setSeoManagerPhone('');
      setSeoAmbulancePhone('');
      setSeoVoiceMode('OWNER_GREETING_WHATSAPP');
    }
    setSeoModalOpen(true);
  };

  const handleSaveSeoNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (seoSaving) return;
    setFormError(null);
    setSeoSaving(true);
    try {
      if (editingSeo) {
        await onUpdateSeoNumber(editingSeo.id, {
          label: seoLabel.trim(),
          seoSource: seoSource.trim(),
          publishedPhone: seoPublishedPhone.trim(),
          virtualDid: seoVirtualDid.trim() || null,
          locationId: seoLocationId,
          siteMapUrl: seoSiteMapUrl.trim() || null,
          managerEscalationPhone: seoManagerPhone.trim(),
          ambulanceDispatchPhone: seoAmbulancePhone.trim() || null,
          voiceMode: seoVoiceMode,
        });
        showToast('SEO number routing updated.');
      } else {
        await onCreateSeoNumber({
          label: seoLabel.trim(),
          seoSource: seoSource.trim(),
          publishedPhone: seoPublishedPhone.trim(),
          virtualDid: seoVirtualDid.trim() || undefined,
          locationId: seoLocationId,
          siteMapUrl: seoSiteMapUrl.trim() || undefined,
          managerEscalationPhone: seoManagerPhone.trim(),
          ambulanceDispatchPhone: seoAmbulancePhone.trim() || undefined,
          voiceMode: seoVoiceMode,
          active: true,
        });
        showToast('New SEO phone line added.');
      }
      setSeoModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save SEO number.');
    } finally {
      setSeoSaving(false);
    }
  };

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-crm-domain.com';

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Switcher */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-blue-200 flex items-center justify-center shrink-0">
            <Headphones className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Voice AI &amp; SEO Leads Hub
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Zero-drop inbound call tracking across branch SEO numbers, WhatsApp site pin &amp; ambulance GPS dispatch, and 1-click conversion to billing.
            </p>
          </div>
        </div>

        <div className="inline-flex bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-1 self-start lg:self-center">
          <button
            type="button"
            onClick={() => setSubTab('INBOX')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1.5 ${
              subTab === 'INBOX'
                ? 'bg-[#1E293B] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#1E293B]'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Leads &amp; Call Inbox</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SEO_CONFIG')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1.5 ${
              subTab === 'SEO_CONFIG'
                ? 'bg-[#1E293B] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#1E293B]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>SEO Numbers &amp; Webhooks</span>
          </button>
        </div>
      </div>

      {/* Action Toast */}
      {actionToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 1: LEADS & CALL INBOX                                       */}
      {/* =================================================================== */}
      {subTab === 'INBOX' && (
        <>
          {/* 5 Clean KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`bg-white border rounded-2xl p-4 text-left cursor-pointer transition-all ${
                statusFilter === 'ALL'
                  ? 'border-[#2563EB] ring-1 ring-[#2563EB]'
                  : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
              }`}
            >
              <span className="text-xs font-medium text-[#64748B]">Total SEO Leads</span>
              <div className="text-2xl font-bold font-mono text-[#1E293B] mt-1.5">
                {kpis.total}
              </div>
              <span className="text-[11px] text-[#64748B]">{kpis.open} active open</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('ESCALATED')}
              className={`bg-white border rounded-2xl p-4 text-left cursor-pointer transition-all ${
                statusFilter === 'ESCALATED'
                  ? 'border-rose-500 ring-1 ring-rose-500'
                  : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Human Escalated</span>
                {kpis.escalated > 0 && <span className="w-2 h-2 rounded-full bg-rose-500" />}
              </div>
              <div className="text-2xl font-bold font-mono text-rose-700 mt-1.5">
                {kpis.escalated}
              </div>
              <span className="text-[11px] text-[#64748B]">Needs manager call</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('AMBULANCE')}
              className={`bg-white border rounded-2xl p-4 text-left cursor-pointer transition-all ${
                statusFilter === 'AMBULANCE'
                  ? 'border-amber-500 ring-1 ring-amber-500'
                  : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Ambulance Queue</span>
                {kpis.ambulance > 0 && <span className="w-2 h-2 rounded-full bg-amber-500" />}
              </div>
              <div className="text-2xl font-bold font-mono text-amber-800 mt-1.5">
                {kpis.ambulance}
              </div>
              <span className="text-[11px] text-[#64748B]">Pickup GPS dispatch</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('BOOKED')}
              className={`bg-white border rounded-2xl p-4 text-left cursor-pointer transition-all ${
                statusFilter === 'BOOKED'
                  ? 'border-emerald-500 ring-1 ring-emerald-500'
                  : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
              }`}
            >
              <span className="text-xs font-medium text-[#64748B]">Converted to Bills</span>
              <div className="text-2xl font-bold font-mono text-emerald-700 mt-1.5">
                {kpis.booked}
              </div>
              <span className="text-[11px] text-[#64748B]">Linked to paid bills</span>
            </button>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 text-left">
              <span className="text-xs font-medium text-[#64748B]">Conversion Rate</span>
              <div className="text-2xl font-bold font-mono text-[#2563EB] mt-1.5">
                {kpis.conversionPct}%
              </div>
              <span className="text-[11px] text-[#64748B]">SEO calls → Bookings</span>
            </div>
          </div>

          {/* Filter & Action Toolbar */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'ESCALATED', label: 'Escalated' },
                  { id: 'AMBULANCE', label: 'Ambulance' },
                  { id: 'OPEN', label: 'Open' },
                  { id: 'BOOKED', label: 'Booked' },
                  { id: 'LOST', label: 'Lost' },
                ] as { id: LeadFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:text-[#1E293B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <select
                aria-label="Filter by SEO number"
                value={seoFilter}
                onChange={(e) => setSeoFilter(e.target.value)}
                className="min-h-[36px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1E293B] cursor-pointer"
              >
                <option value="ALL">All SEO Lines</option>
                {seoNumbers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search phone, pet, area..."
                  className="w-full min-h-[38px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => handleOpenManualOrSim('MANUAL')}
                className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1] rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Lead</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenManualOrSim('SIMULATE')}
                className="min-h-[38px] px-3.5 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Test AI Call</span>
              </button>
            </div>
          </div>

          {/* Leads Feed */}
          {filteredLeads.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
                <PhoneCall className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-[#1E293B]">No inbound SEO leads yet</h3>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                Incoming calls from Bolna AI / Exotel / WhatsApp webhooks appear here automatically in real time — or run a live simulation right now to test the full flow.
              </p>
              <button
                type="button"
                onClick={() => handleOpenManualOrSim('SIMULATE')}
                className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Simulate Incoming AI Call</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeads.map((lead) => {
                const isExpanded = expandedLeadId === lead.id;
                const latestCall = lead.callLogs?.[0];
                const isBooked = lead.status === 'BOOKED';

                return (
                  <div
                    key={lead.id}
                    className={`bg-white border rounded-2xl p-4 sm:p-5 transition-all ${
                      lead.status === 'ESCALATED'
                        ? 'border-rose-300 shadow-xs'
                        : lead.visitMode === 'AMBULANCE_REQUIRED' && !isBooked
                        ? 'border-amber-300 shadow-xs'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      {/* Left: Lead Identity, SEO Source, Service & AI Summary */}
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#1E293B]">
                            {lead.customerName || 'Inbound Caller'}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#2563EB]">
                            {lead.callerPhone}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                            {lead.languageDetected}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                              lead.status === 'BOOKED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : lead.status === 'ESCALATED'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : lead.status === 'AMBULANCE_DISPATCHED'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : lead.status === 'LOST'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                            }`}
                          >
                            {lead.status.replace(/_/g, ' ')}
                          </span>
                          {lead.visitMode === 'AMBULANCE_REQUIRED' && (
                            <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                              <Ambulance className="w-3 h-3" />
                              <span>Ambulance Needed</span>
                            </span>
                          )}
                          {lead.visitMode === 'SELF_VISIT' && (
                            <span className="inline-flex items-center space-x-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
                              <MapPin className="w-3 h-3" />
                              <span>Self-Visit</span>
                            </span>
                          )}
                          <span className="text-[11px] text-[#64748B]">
                            · {formatTimeAgo(lead.lastCallAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
                          <span>
                            <strong>SEO Line:</strong> {lead.seoSourceLabel} ({lead.locationName})
                          </span>
                          {lead.petName && (
                            <span>
                              · <strong>Pet:</strong> {lead.petName}
                              {lead.petType ? ` (${lead.petType})` : ''}
                            </span>
                          )}
                          {lead.serviceInterest && (
                            <span>
                              · <strong>Service:</strong>{' '}
                              <span className="font-mono font-bold">{lead.serviceInterest}</span>
                            </span>
                          )}
                          {lead.quotedAmount !== undefined && (
                            <span>
                              · <strong>Quoted:</strong>{' '}
                              <span className="font-mono font-bold text-[#1E293B]">
                                ₹{lead.quotedAmount.toLocaleString('en-IN')}
                              </span>
                            </span>
                          )}
                        </div>

                        {lead.escalationReason && (
                          <div className="inline-flex items-center space-x-1.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
                            <PhoneForwarded className="w-3.5 h-3.5 shrink-0" />
                            <span>Escalation Reason: {lead.escalationReason}</span>
                          </div>
                        )}

                        {(lead.pickupAddress || lead.pickupMapUrl) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-amber-950 bg-amber-50/70 border border-amber-200 px-3 py-1.5 rounded-xl">
                            <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>{lead.pickupAddress || 'Customer GPS Pickup Pin Received'}</span>
                            {lead.pickupMapUrl && (
                              <a
                                href={lead.pickupMapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center space-x-1 font-bold text-[#2563EB] hover:underline"
                              >
                                <span>Open GPS Pin</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}

                        {lead.aiSummary && (
                          <p className="text-xs text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
                            {lead.aiSummary}
                          </p>
                        )}
                      </div>

                      {/* Right: 1-Tap Action Buttons */}
                      <div className="flex flex-wrap lg:flex-col items-stretch lg:items-end gap-2 shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyLeadId === lead.id}
                            onClick={() => void handleSendSitePinWhatsapp(lead)}
                            className="min-h-[36px] px-3 py-1.5 bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-blue-200 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{lead.sitePinSentAt ? 'Resend Site Pin' : 'Send Site Pin'}</span>
                          </button>

                          {lead.visitMode === 'AMBULANCE_REQUIRED' && !isBooked && (
                            <button
                              type="button"
                              disabled={busyLeadId === lead.id}
                              onClick={() => void handleDispatchAmbulanceWhatsapp(lead)}
                              className="min-h-[36px] px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
                            >
                              <Ambulance className="w-3.5 h-3.5" />
                              <span>
                                {lead.ambulanceDispatchedAt
                                  ? 'Re-Alert Driver'
                                  : 'Dispatch Ambulance'}
                              </span>
                            </button>
                          )}

                          {!isBooked && (
                            <button
                              type="button"
                              onClick={() => onConvertLeadToBooking(lead)}
                              className="min-h-[36px] px-3.5 py-1.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>Book &amp; Bill</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {!isBooked && (
                            <select
                              aria-label="Update lead status"
                              value={lead.status}
                              onChange={(e) =>
                                void onUpdateLead(lead.id, {
                                  status: e.target.value as LeadStatus,
                                })
                              }
                              className="min-h-[32px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#475569] cursor-pointer"
                            >
                              <option value="NEW">New</option>
                              <option value="AI_HANDLED">AI Handled</option>
                              <option value="ESCALATED">Escalated</option>
                              <option value="AMBULANCE_DISPATCHED">Ambulance Dispatched</option>
                              <option value="FOLLOW_UP">Follow Up</option>
                              <option value="LOST">Lost</option>
                            </select>
                          )}

                          {latestCall && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLeadId(isExpanded ? null : lead.id)
                              }
                              className="min-h-[32px] px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg text-[11px] font-semibold text-[#475569] inline-flex items-center space-x-1 cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Call Log ({lead.callLogs?.length || 1})</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expandable Call Transcript & Audio Recording Drawer */}
                    {isExpanded && lead.callLogs && lead.callLogs.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-3">
                        {lead.callLogs.map((call) => (
                          <div
                            key={call.id}
                            className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                              <span className="font-mono font-bold text-[#1E293B]">
                                {call.outcome.replace(/_/g, ' ')} · {call.durationSeconds}s ·{' '}
                                {call.languageDetected}
                              </span>
                              <span>{new Date(call.startedAt).toLocaleString('en-IN')}</span>
                            </div>

                            {call.recordingUrl && (
                              <audio controls src={call.recordingUrl} className="w-full h-9" />
                            )}

                            {call.transcript && (
                              <pre className="whitespace-pre-wrap font-sans text-xs text-[#334155] bg-white border border-[#E2E8F0] rounded-lg p-3 leading-relaxed">
                                {call.transcript}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: SEO NUMBERS MASTER & VOICE WEBHOOK INTEGRATION           */}
      {/* =================================================================== */}
      {subTab === 'SEO_CONFIG' && (
        <div className="space-y-6">
          {/* Webhook Endpoint Integration Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1E293B]">
                  Voice AI, Exotel/Plivo &amp; WhatsApp API Endpoints
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Configure these two URLs in Bolna AI / Exotel / Sarvam / WhatsApp API with header{' '}
                  <code className="font-mono bg-[#F1F5F9] px-1.5 py-0.5 rounded text-[#1E293B]">
                    x-voice-api-key: &lt;VOICE_API_SECRET&gt;
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(
                    `Catalog GET: ${originUrl}/api/voice/catalog?dialedNumber={{to}}\nWebhook POST: ${originUrl}/api/voice/webhook`
                  );
                  setCopiedWebhook(true);
                  setTimeout(() => setCopiedWebhook(false), 3000);
                }}
                className="min-h-[38px] px-3.5 py-1.5 bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-blue-200 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer self-start"
              >
                {copiedWebhook ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied Endpoints</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Endpoints</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] font-bold uppercase text-emerald-700">
                  GET · Live Branch Catalog &amp; Pricing
                </span>
                <code className="block font-mono text-[#1E293B] break-all">
                  {originUrl}/api/voice/catalog?dialedNumber=&#123;&#123;to&#125;&#125;
                </code>
              </div>
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#2563EB]">
                  POST · Inbound Call / Escalation / Ambulance Webhook
                </span>
                <code className="block font-mono text-[#1E293B] break-all">
                  {originUrl}/api/voice/webhook
                </code>
              </div>
            </div>
          </div>

          {/* Branch-Wise SEO Numbers Master List */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1E293B]">
                  Branch SEO Phone Numbers ({seoNumbers.length})
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Map each published SEO SIM + Cloud Virtual DID to its exact branch, Google Maps site pin, Manager phone, and Ambulance dispatch number.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openSeoModal()}
                  className="min-h-[40px] px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer self-start"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add SEO Number</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {seoNumbers.map((seo) => {
                const lineLeads = leads.filter((l) => l.seoNumberId === seo.id);
                const lineBooked = lineLeads.filter((l) => l.status === 'BOOKED').length;

                return (
                  <div
                    key={seo.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1E293B]">{seo.label}</span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] border border-blue-200">
                          {seo.locationName || seo.locationId}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {formatVoiceModeLabel(seo.voiceMode)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                        <span>
                          <strong>Published SEO SIM:</strong>{' '}
                          <span className="font-mono font-bold text-[#1E293B]">
                            {seo.publishedPhone}
                          </span>
                        </span>
                        {seo.virtualDid && (
                          <span>
                            <strong>Cloud DID:</strong>{' '}
                            <span className="font-mono">{seo.virtualDid}</span>
                          </span>
                        )}
                        <span>
                          <strong>Manager:</strong>{' '}
                          <span className="font-mono">{seo.managerEscalationPhone}</span>
                        </span>
                        {seo.ambulanceDispatchPhone && (
                          <span>
                            <strong>Ambulance:</strong>{' '}
                            <span className="font-mono">{seo.ambulanceDispatchPhone}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                        <span>Source: {seo.seoSource}</span>
                        <span>
                          · <strong>{lineLeads.length}</strong> leads /{' '}
                          <strong className="text-emerald-700">{lineBooked}</strong> booked
                        </span>
                        {seo.siteMapUrl && (
                          <a
                            href={seo.siteMapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#2563EB] font-semibold hover:underline inline-flex items-center space-x-1"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Site Pin</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openSeoModal(seo)}
                          className="min-h-[36px] px-3 py-1.5 bg-white hover:bg-[#F1F5F9] text-[#1E293B] border border-[#CBD5E1] rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Edit Routing
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete SEO number "${seo.label}"?`)) {
                              void onDeleteSeoNumber(seo.id);
                            }
                          }}
                          aria-label={`Delete ${seo.label}`}
                          className="min-h-[36px] px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Manual Lead / AI Call Simulator Modal */}
      {modalMode !== 'NONE' && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1E293B]">
                  {modalMode === 'SIMULATE'
                    ? 'Simulate Inbound AI Voice Call'
                    : 'Log Manual SEO / Phone Lead'}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {modalMode === 'SIMULATE'
                    ? 'Tests the live POST /api/voice/webhook pipeline end-to-end.'
                    : 'Record an inbound phone inquiry into the lead pipeline.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode('NONE')}
                className="p-1.5 rounded-xl hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitLeadModal} className="space-y-3.5 text-xs">
              {modalMode === 'SIMULATE' && (
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Test Scenario</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'SELF_VISIT', label: 'Self-Visit + Pin' },
                      { id: 'AMBULANCE', label: 'Ambulance GPS' },
                      { id: 'ESCALATED', label: 'Human Escalated' },
                    ].map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() =>
                          setSimScenario(sc.id as 'SELF_VISIT' | 'AMBULANCE' | 'ESCALATED')
                        }
                        className={`min-h-[38px] px-2 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          simScenario === sc.id
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#1E293B] mb-1">SEO Phone Line</label>
                  <select
                    value={simSeoId}
                    onChange={(e) => setSimSeoId(e.target.value)}
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-semibold text-[#1E293B]"
                  >
                    {seoNumbers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.publishedPhone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Caller Phone *</label>
                  <input
                    type="tel"
                    required
                    value={simCallerPhone}
                    onChange={(e) => setSimCallerPhone(e.target.value)}
                    placeholder="+91 98112 44556"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={simCustomerName}
                    onChange={(e) => setSimCustomerName(e.target.value)}
                    placeholder="e.g. Rohan Malhotra"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Pet Name</label>
                  <input
                    type="text"
                    value={simPetName}
                    onChange={(e) => setSimPetName(e.target.value)}
                    placeholder="e.g. Bruno"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Service Interest</label>
                  <select
                    value={simServiceInterest}
                    onChange={(e) => setSimServiceInterest(e.target.value as ServiceType)}
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  >
                    <option value="CREMATION">CREMATION</option>
                    <option value="BURIAL">BURIAL</option>
                  </select>
                </div>

                {modalMode === 'MANUAL' && (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#1E293B] mb-1">Visit Mode</label>
                    <select
                      value={simVisitMode}
                      onChange={(e) => setSimVisitMode(e.target.value as LeadVisitMode)}
                      className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                    >
                      <option value="SELF_VISIT">Self-Visit (Send Site Pin)</option>
                      <option value="AMBULANCE_REQUIRED">Pet Ambulance Required</option>
                      <option value="INQUIRY_ONLY">Price Inquiry Only</option>
                    </select>
                  </div>
                )}

                {(modalMode === 'MANUAL' || simScenario === 'AMBULANCE') && (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#1E293B] mb-1">
                      Pickup / Customer Address
                    </label>
                    <input
                      type="text"
                      value={simPickupAddress}
                      onChange={(e) => setSimPickupAddress(e.target.value)}
                      placeholder="Area / Address for pickup"
                      className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setModalMode('NONE')}
                  className="min-h-[40px] px-4 py-2 bg-white border border-[#CBD5E1] rounded-xl font-bold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="min-h-[40px] px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold inline-flex items-center space-x-2 cursor-pointer"
                >
                  {formSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {modalMode === 'SIMULATE' ? 'Trigger AI Call Webhook' : 'Save Lead'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SEO Number Add/Edit Modal */}
      {seoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#1E293B]">
                {editingSeo ? 'Edit SEO Phone Line' : 'Add Branch SEO Phone Line'}
              </h3>
              <button
                type="button"
                onClick={() => setSeoModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveSeoNumber} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Line Label *</label>
                  <input
                    type="text"
                    required
                    value={seoLabel}
                    onChange={(e) => setSeoLabel(e.target.value)}
                    placeholder="e.g. Gurugram SEO Line"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">SEO Source *</label>
                  <input
                    type="text"
                    required
                    value={seoSource}
                    onChange={(e) => setSeoSource(e.target.value)}
                    placeholder="Google Business Profile"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">
                    Published SEO SIM *
                  </label>
                  <input
                    type="tel"
                    required
                    value={seoPublishedPhone}
                    onChange={(e) => setSeoPublishedPhone(e.target.value)}
                    placeholder="+91 98765 00004"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">
                    Cloud Virtual DID (Exotel/Plivo)
                  </label>
                  <input
                    type="tel"
                    value={seoVirtualDid}
                    onChange={(e) => setSeoVirtualDid(e.target.value)}
                    placeholder="Optional forwarded DID"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Mapped Branch *</label>
                  <select
                    value={seoLocationId}
                    onChange={(e) => setSeoLocationId(e.target.value)}
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">Voice AI Mode *</label>
                  <select
                    value={seoVoiceMode}
                    onChange={(e) => setSeoVoiceMode(e.target.value as VoiceRoutingMode)}
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2"
                  >
                    <option value="OWNER_GREETING_WHATSAPP">Mode 1: Owner Voice + WhatsApp AI</option>
                    <option value="AI_VOICE_HYBRID">Mode 2: Hinglish AI Voice + WhatsApp</option>
                    <option value="DIRECT_MANAGER">Direct to Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">
                    Branch Manager Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={seoManagerPhone}
                    onChange={(e) => setSeoManagerPhone(e.target.value)}
                    placeholder="+91 98765 00001"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E293B] mb-1">
                    Ambulance Dispatch Phone
                  </label>
                  <input
                    type="tel"
                    value={seoAmbulancePhone}
                    onChange={(e) => setSeoAmbulancePhone(e.target.value)}
                    placeholder="+91 98765 00011"
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#1E293B] mb-1">
                    Branch Google Maps Site Pin URL
                  </label>
                  <input
                    type="url"
                    value={seoSiteMapUrl}
                    onChange={(e) => setSeoSiteMapUrl(e.target.value)}
                    placeholder="https://maps.google.com/?q=..."
                    className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setSeoModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 bg-white border border-[#CBD5E1] rounded-xl font-bold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={seoSaving}
                  className="min-h-[40px] px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold inline-flex items-center space-x-2 cursor-pointer"
                >
                  {seoSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save SEO Routing</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

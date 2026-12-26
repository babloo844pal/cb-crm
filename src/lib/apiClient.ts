import type {
  AppUser,
  AuditLog,
  BillRecord,
  BillsAccountingResponse,
  ComboPackage,
  CustomerBooking,
  ImportCommitResponse,
  ImportValidationResponse,
  LeadRecord,
  LeadStatus,
  LeadVisitMode,
  Location,
  NamePlateSubscription,
  PublicBillRecord,
  RenewSubscriptionInput,
  RevenueStats,
  SeoNumberRecord,
  ServiceItem,
  ServiceType,
  SubscriptionStatus,
  VoiceRoutingMode,
  CallOutcome,
  CallSentiment,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`,
      typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED'
    );
  }

  return payload as T;
}

export interface BootstrapPayload {
  user: AppUser;
  locations: Location[];
  services: ServiceItem[];
  combos: ComboPackage[];
  bookings: CustomerBooking[];
  bills: BillRecord[];
  subscriptions: NamePlateSubscription[];
  auditLogs: AuditLog[];
  users: AppUser[];
  seoNumbers: SeoNumberRecord[];
  leads: LeadRecord[];
  stats: RevenueStats;
}

export interface CreateBookingInput {
  locationId: string;
  serviceType: ServiceType;
  customerName: string;
  customerPhone: string;
  whatsappNumber?: string;
  address: string;
  petName: string;
  petType: 'Dog' | 'Cat' | 'Bird' | 'Other';
  petBreed?: string;
  petAge?: string;
  plotSector?: 'Sector A' | 'Sector B' | 'Sector C';
  plotRow?: string;
  plotSeat?: string;
  selectionType: 'COMBO' | 'STANDALONE';
  selectedComboPackageId?: string;
  selectedServiceIds?: string[];
  paymentMethod: 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
  paymentReference?: string;
  paymentDate: string;
  paymentVerified: true;
  cremationDisposition?: string;
  cremationWitness?: boolean;
  leadId?: string;
  notes?: string;
}

export interface AuditVerificationResult {
  auditLog: AuditLog;
  verification: {
    tagSerial: string;
    subscription?: NamePlateSubscription;
    statusResult: SubscriptionStatus;
    notes: string;
  };
}

export const apiClient = {
  getSession() {
    return requestJson<{ authenticated: boolean; user: AppUser | null }>('/api/auth/session', {
      method: 'GET',
    });
  },

  createSession(idToken: string) {
    return requestJson<{ authenticated: boolean; user: AppUser }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  },

  deleteSession() {
    return requestJson<{ authenticated: boolean; user: null }>('/api/auth/session', {
      method: 'DELETE',
    });
  },

  getBootstrap(locationId?: string) {
    const query =
      locationId && locationId !== 'ALL'
        ? `?locationId=${encodeURIComponent(locationId)}`
        : '';
    return requestJson<BootstrapPayload>(`/api/bootstrap${query}`, { method: 'GET' });
  },

  createBooking(input: CreateBookingInput) {
    return requestJson<{
      booking: CustomerBooking;
      subscription?: NamePlateSubscription;
      bill: BillRecord;
    }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  renewSubscription(subId: string, input: RenewSubscriptionInput) {
    return requestJson<{ subscription: NamePlateSubscription; bill: BillRecord }>(
      `/api/subscriptions/${encodeURIComponent(subId)}/renew`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  },

  getBills(filters?: {
    startDate?: string;
    endDate?: string;
    locationId?: string;
    serviceId?: string;
    paymentMethod?: string;
    status?: string;
    q?: string;
  }) {
    const params = new URLSearchParams();
    if (filters?.startDate) params.set('startDate', filters.startDate);
    if (filters?.endDate) params.set('endDate', filters.endDate);
    if (filters?.locationId && filters.locationId !== 'ALL') {
      params.set('locationId', filters.locationId);
    }
    if (filters?.serviceId && filters.serviceId !== 'ALL') {
      params.set('serviceId', filters.serviceId);
    }
    if (filters?.paymentMethod && filters.paymentMethod !== 'ALL') {
      params.set('paymentMethod', filters.paymentMethod);
    }
    if (filters?.status && filters.status !== 'ALL') {
      params.set('status', filters.status);
    }
    if (filters?.q?.trim()) params.set('q', filters.q.trim());

    const qs = params.toString();
    return requestJson<BillsAccountingResponse>(`/api/bills${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },

  getBill(id: string) {
    return requestJson<{ bill: BillRecord }>(`/api/bills/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
  },

  logBillWhatsapp(id: string) {
    return requestJson<{ bill: BillRecord }>(
      `/api/bills/${encodeURIComponent(id)}/whatsapp`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  cancelBill(id: string, reason: string) {
    return requestJson<{ bill: BillRecord }>(
      `/api/bills/${encodeURIComponent(id)}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },

  getPublicBill(token: string) {
    return requestJson<{ bill: PublicBillRecord }>(
      `/api/public/bills/${encodeURIComponent(token)}`,
      { method: 'GET' }
    );
  },

  logSubscriptionReminder(subId: string) {
    return requestJson<{ subscription: NamePlateSubscription }>(
      `/api/subscriptions/${encodeURIComponent(subId)}/reminder`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  verifyAuditTag(input: {
    tagSerial: string;
    plotSector: string;
    plotNumber: string;
    locationId?: string;
  }) {
    return requestJson<AuditVerificationResult>('/api/audits', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  createLocation(input: {
    name: string;
    code: string;
    address: string;
    phone: string;
    totalPlots: number;
    supportedServices: ServiceType[];
  }) {
    return requestJson<{ location: Location }>('/api/locations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateLocation(
    id: string,
    input: {
      name: string;
      code: string;
      address: string;
      phone: string;
      totalPlots: number;
      occupiedPlots: number;
      supportedServices: ServiceType[];
    }
  ) {
    return requestJson<{ location: Location }>(
      `/api/locations/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  createService(input: {
    name: string;
    description: string;
    price: number;
    category: ServiceItem['category'];
    isSubscription?: boolean;
    effectiveFrom?: string;
    effectiveTo?: string;
  }) {
    return requestJson<{ service: ServiceItem }>('/api/services', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateService(
    id: string,
    input: {
      name: string;
      description: string;
      price: number;
      category: ServiceItem['category'];
      active: boolean;
      effectiveFrom?: string;
      effectiveTo?: string;
    }
  ) {
    return requestJson<{ service: ServiceItem }>(
      `/api/services/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  createCombo(input: {
    packageName: string;
    description: string;
    bundledServiceIds: string[];
    comboPrice: number;
    category?: ComboPackage['category'];
    effectiveFrom?: string;
    effectiveTo?: string;
  }) {
    return requestJson<{ combo: ComboPackage }>('/api/combos', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCombo(
    id: string,
    input: {
      packageName: string;
      description: string;
      bundledServiceIds: string[];
      comboPrice: number;
      category?: ComboPackage['category'];
      active: boolean;
      effectiveFrom?: string;
      effectiveTo?: string;
    }
  ) {
    return requestJson<{ combo: ComboPackage }>(
      `/api/combos/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  inviteStaff(input: {
    email: string;
    displayName?: string;
    role: 'ADMIN' | 'MANAGER' | 'OPERATOR';
    assignedLocationId?: string;
  }) {
    return requestJson<{ user: AppUser }>('/api/staff', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateStaff(
    uid: string,
    input: {
      displayName?: string;
      role: 'ADMIN' | 'MANAGER' | 'OPERATOR';
      assignedLocationId?: string | null;
    }
  ) {
    return requestJson<{ user: AppUser }>(
      `/api/staff/${encodeURIComponent(uid)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  removeStaff(uid: string) {
    return requestJson<{ deleted: boolean; uid: string }>(
      `/api/staff/${encodeURIComponent(uid)}`,
      { method: 'DELETE' }
    );
  },

  async previewExcelImport(file: File): Promise<ImportValidationResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('mode', 'preview');

    const response = await fetch('/api/import/bookings', {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        response.status,
        typeof payload.error === 'string'
          ? payload.error
          : `Validation failed with status ${response.status}`,
        typeof payload.code === 'string' ? payload.code : 'IMPORT_PREVIEW_FAILED'
      );
    }
    return payload as ImportValidationResponse;
  },

  async commitExcelImport(
    file: File,
    options?: { skipErrors?: boolean }
  ): Promise<ImportCommitResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('mode', 'commit');
    formData.append('skipErrors', options?.skipErrors ? 'true' : 'false');

    const response = await fetch('/api/import/bookings', {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        response.status,
        typeof payload.error === 'string'
          ? payload.error
          : `Import sync failed with status ${response.status}`,
        typeof payload.code === 'string' ? payload.code : 'IMPORT_COMMIT_FAILED'
      );
    }
    return payload as ImportCommitResponse;
  },

  // --- Voice AI CRM: SEO Numbers & Leads Inbox ---
  createSeoNumber(input: {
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
  }) {
    return requestJson<{ seoNumber: SeoNumberRecord }>('/api/seo-numbers', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateSeoNumber(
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
  ) {
    return requestJson<{ seoNumber: SeoNumberRecord }>(
      `/api/seo-numbers/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  deleteSeoNumber(id: string) {
    return requestJson<{ deleted: boolean; id: string }>(
      `/api/seo-numbers/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  createLead(input: {
    locationId?: string;
    seoNumberId?: string;
    callerPhone: string;
    whatsappNumber?: string;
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
    pickupMapUrl?: string;
    sentiment?: CallSentiment;
    escalatedToHuman?: boolean;
    escalationReason?: string;
    outcome?: CallOutcome;
    durationSeconds?: number;
    aiSummary?: string;
    transcript?: string;
    notes?: string;
  }) {
    return requestJson<{ lead: LeadRecord }>('/api/leads', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateLead(
    id: string,
    input: {
      customerName?: string;
      petName?: string;
      petType?: 'Dog' | 'Cat' | 'Bird' | 'Other' | null;
      serviceInterest?: ServiceType | null;
      visitMode?: LeadVisitMode;
      quotedAmount?: number | null;
      pickupAddress?: string;
      pickupLatitude?: number | null;
      pickupLongitude?: number | null;
      pickupMapUrl?: string | null;
      status?: LeadStatus;
      escalatedToHuman?: boolean;
      escalationReason?: string;
      markSitePinSent?: boolean;
      markAmbulanceDispatched?: boolean;
      notes?: string;
    }
  ) {
    return requestJson<{ lead: LeadRecord }>(`/api/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  simulateVoiceWebhook(input: {
    eventType:
      | 'CALL_STARTED'
      | 'CALL_COMPLETED'
      | 'HUMAN_ESCALATED'
      | 'AMBULANCE_PIN_RECEIVED'
      | 'WHATSAPP_SENT';
    externalCallId?: string;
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
    outcome?: CallOutcome;
    sentiment?: CallSentiment;
    escalatedToHuman?: boolean;
    escalationReason?: string;
    aiSummary?: string;
    transcript?: string;
  }) {
    return requestJson<{
      lead: LeadRecord;
      routing: {
        locationId: string;
        branchName: string;
        siteMapUrl: string | null;
        managerEscalationPhone: string;
        ambulanceDispatchPhone: string;
        voiceMode: VoiceRoutingMode;
      };
      escalationBrief: string;
    }>('/api/voice/webhook', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};

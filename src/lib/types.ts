export type SubscriptionStatus = 'ACTIVE' | 'EXPIRED' | 'EXPIRING_SOON' | 'ALLOTTED_TODAY' | 'RENEWED_TODAY' | 'UNAUTHORIZED' | 'PENDING_RENEWAL';
export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'OPERATOR';
export type ServiceType = 'BURIAL' | 'CREMATION';
export type PaymentMethod = 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';

export interface RenewSubscriptionInput {
  durationMonths: number;
  billedAmount: number;
  discountAmount?: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  paymentDate: string;
  paymentVerified: true;
  notes?: string;
}

export function isAdminRole(role?: UserRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export interface Location {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  totalPlots: number;
  occupiedPlots: number;
  availablePlots: number;
  supportedServices: ServiceType[];
}

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  assignedLocationId?: string;
  invitedBy?: string;
  status: 'ACTIVE' | 'INVITED';
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: 'BURIAL' | 'CREMATION' | 'NAME_PLATE' | 'MAINTENANCE' | 'ADDON';
  isSubscription?: boolean;
  subscriptionYears?: number;
  active?: boolean;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export type ServicePackage = ServiceItem;

export interface ComboPackage {
  id: string;
  packageName: string;
  description: string;
  bundledServiceIds: string[];
  totalOriginalPrice: number;
  comboPrice: number;
  savings: number;
  includesNamePlate: boolean;
  category?: 'BURIAL' | 'CREMATION' | 'ALL';
  active: boolean;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface CustomerBooking {
  id: string;
  receiptNo: string;
  locationId: string;
  locationName: string;
  serviceType?: ServiceType;
  customerName: string;
  ownerName?: string;
  customerPhone: string;
  ownerPhone?: string;
  whatsappNumber: string;
  address: string;
  petName: string;
  petType: 'Dog' | 'Cat' | 'Bird' | 'Other';
  petSpecies?: 'Dog' | 'Cat' | 'Bird' | 'Other';
  petBreed?: string;
  petAge?: string;
  plotSector: string;
  plotRow?: string;
  plotNumber: string;
  selectedServiceIds: string[];
  selectedComboPackageId?: string;
  totalAmount: number;
  paymentMethod: 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
  paymentStatus: 'PAID' | 'PENDING';
  bookingDate: string;
  burialDate?: string;
  serviceCharge?: number;
  hasNamePlate: boolean;
  createdByStaff: string;
  notes?: string;
}

export type BurialRecord = CustomerBooking;

export interface NamePlateSubscription {
  id: string;
  bookingId?: string;
  burialId?: string;
  locationId: string;
  locationName?: string;
  tagSerial: string;
  qrCodeUrl?: string;
  petName: string;
  customerName: string;
  ownerName?: string;
  customerPhone: string;
  ownerPhone?: string;
  whatsappNumber: string;
  plotSector: string;
  plotNumber: string;
  amountPaid: number;
  allotmentDate?: string;
  startDate?: string;
  expiryDate: string;
  daysUntilExpiry: number;
  status: SubscriptionStatus;
  isRenewedToday?: boolean;
  isAllottedToday?: boolean;
  lastReminderSentAt?: string;
  workOrderIssued?: boolean;
  installedBy?: string;
  installationDate?: string;
}

export interface AuditLog {
  id: string;
  locationId: string;
  tagSerial: string;
  plotSector: string;
  plotNumber: string;
  scannedAt: string;
  scannedBy: string;
  statusResult: SubscriptionStatus;
  petName: string;
  actionTaken?: string;
  flaggedForRemoval?: boolean;
}

export interface RevenueStats {
  todayCollection: number;
  sevenDaysCollection: number;
  fifteenDaysCollection: number;
  thirtyDaysCollection: number;
  totalAllottedToday: number;
  totalRenewedToday: number;
  expiringIn1Day: number;
  expiringIn7Days: number;
  expiringIn15Days: number;
  expiringIn30Days: number;
}

export type BillSourceType = 'BOOKING' | 'RENEWAL';
export type BillStatus = 'PAID' | 'CANCELLED';

export interface BillLineItem {
  id: string;
  serviceId?: string;
  itemName: string;
  itemCategory: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  sortOrder: number;
}

export interface BillRecord {
  id: string;
  billNumber: string;
  financialYear: string;
  sourceType: BillSourceType;
  status: BillStatus;
  locationId: string;
  locationName: string;
  locationCode: string;
  locationAddress: string;
  locationPhone: string;
  bookingId?: string;
  subscriptionId?: string;
  renewalId?: string;
  customerName: string;
  customerPhone: string;
  whatsappNumber: string;
  customerEmail?: string;
  customerAddress: string;
  petName: string;
  petType: string;
  petBreed?: string;
  serviceType?: ServiceType;
  tagSerial?: string;
  qrCodeUrl?: string;
  comboPackageName?: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountInWords: string;
  paymentMethod: 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
  billDate: string;
  issuedAt: string;
  issuedByStaff: string;
  notes?: string;
  publicToken: string;
  whatsappSentAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  cancelledByStaff?: string;
  lineItems: BillLineItem[];
}

export interface PublicBillRecord {
  billNumber: string;
  financialYear: string;
  sourceType: BillSourceType;
  status: BillStatus;
  locationName: string;
  locationCode: string;
  locationAddress: string;
  locationPhone: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  petName: string;
  petType: string;
  petBreed?: string;
  serviceType?: ServiceType;
  tagSerial?: string;
  qrCodeUrl?: string;
  comboPackageName?: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountInWords: string;
  paymentMethod: 'QR_CODE' | 'CASH' | 'WHATSAPP_PAY_LINK' | 'ONLINE_UPI';
  billDate: string;
  issuedAt: string;
  cancelledAt?: string;
  cancelReason?: string;
  lineItems: BillLineItem[];
}

export interface BillingSummaryStats {
  totalBills: number;
  paidBills: number;
  cancelledBills: number;
  grossSubtotal: number;
  totalDiscount: number;
  netCollected: number;
  cashCollected: number;
  digitalCollected: number;
}

export interface DateWiseAccountingRow {
  date: string;
  billCount: number;
  cashAmount: number;
  digitalAmount: number;
  discountAmount: number;
  totalCollected: number;
}

export interface LocationWiseAccountingRow {
  locationId: string;
  locationName: string;
  locationCode: string;
  billCount: number;
  cashAmount: number;
  digitalAmount: number;
  totalCollected: number;
}

export interface ServiceWiseAccountingRow {
  serviceKey: string;
  itemName: string;
  itemCategory: string;
  quantitySold: number;
  billCount: number;
  grossAmount: number;
  estimatedNetAmount: number;
}

export interface BillsAccountingResponse {
  bills: BillRecord[];
  summary: BillingSummaryStats;
  dateWise: DateWiseAccountingRow[];
  locationWise: LocationWiseAccountingRow[];
  serviceWise: ServiceWiseAccountingRow[];
}

export type ImportRowStatus = 'VALID' | 'DUPLICATE' | 'ERROR';

export interface ImportPreviewRow {
  rowNumber: number;
  status: ImportRowStatus;
  errors: string[];
  warnings: string[];
  bookingDate: string;
  locationId: string;
  locationCode: string;
  locationName: string;
  serviceType: ServiceType;
  customerName: string;
  customerPhone: string;
  petName: string;
  petType: 'Dog' | 'Cat' | 'Bird' | 'Other';
  packageLabel: string;
  hasNamePlate: boolean;
  namePlateExpiryDate?: string;
  existingTagSerial?: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  address: string;
  oldReceiptRef?: string;
  notes?: string;
}

export interface ImportValidationResponse {
  mode: 'preview';
  fileName: string;
  summary: {
    totalRows: number;
    validRows: number;
    duplicateRows: number;
    errorRows: number;
    namePlatesCount: number;
    totalAmount: number;
  };
  rows: ImportPreviewRow[];
}

export interface ImportCommitResponse {
  mode: 'commit';
  fileName: string;
  summary: {
    totalRows: number;
    importedCount: number;
    subscriptionsCreated: number;
    billsGenerated: number;
    duplicatesSkipped: number;
    errorsSkipped: number;
    totalAmountImported: number;
  };
  importedRecords: {
    rowNumber: number;
    billNumber: string;
    customerName: string;
    petName: string;
    bookingDate: string;
    totalAmount: number;
    tagSerial?: string;
    expiryDate?: string;
  }[];
  skippedRows: ImportPreviewRow[];
}

export type VoiceRoutingMode = 'OWNER_GREETING_WHATSAPP' | 'AI_VOICE_HYBRID' | 'DIRECT_MANAGER';
export type LeadStatus =
  | 'NEW'
  | 'AI_HANDLED'
  | 'ESCALATED'
  | 'AMBULANCE_DISPATCHED'
  | 'FOLLOW_UP'
  | 'BOOKED'
  | 'LOST';
export type LeadVisitMode = 'INQUIRY_ONLY' | 'SELF_VISIT' | 'AMBULANCE_REQUIRED';
export type CallSentiment = 'CALM' | 'DISTRESSED' | 'DISSATISFIED';
export type CallOutcome =
  | 'AI_COMPLETED'
  | 'TRANSFERRED_HUMAN'
  | 'MISSED_RECOVERED'
  | 'ABANDONED'
  | 'MANUAL_LOG';

export interface SeoNumberRecord {
  id: string;
  label: string;
  seoSource: string;
  publishedPhone: string;
  virtualDid?: string;
  locationId: string;
  locationName?: string;
  locationCode?: string;
  siteMapUrl?: string;
  managerEscalationPhone: string;
  ambulanceDispatchPhone?: string;
  voiceMode: VoiceRoutingMode;
  active: boolean;
}

export interface CallLogRecord {
  id: string;
  externalCallId?: string;
  leadId: string;
  locationId: string;
  seoNumberId?: string;
  callerPhone: string;
  dialedNumber?: string;
  durationSeconds: number;
  languageDetected: string;
  outcome: CallOutcome;
  sentiment: CallSentiment;
  escalatedToHuman: boolean;
  escalationReason?: string;
  recordingUrl?: string;
  aiSummary?: string;
  transcript?: string;
  startedAt: string;
  endedAt?: string;
}

export interface LeadRecord {
  id: string;
  locationId: string;
  locationName: string;
  seoNumberId?: string;
  seoSourceLabel: string;
  dialedNumber?: string;
  callerPhone: string;
  whatsappNumber: string;
  customerName?: string;
  petName?: string;
  petType?: 'Dog' | 'Cat' | 'Bird' | 'Other';
  serviceInterest?: ServiceType;
  visitMode: LeadVisitMode;
  languageDetected: string;
  quotedAmount?: number;
  pickupAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  pickupMapUrl?: string;
  ambulanceDispatchedAt?: string;
  sitePinSentAt?: string;
  sentiment: CallSentiment;
  escalatedToHuman: boolean;
  escalationReason?: string;
  status: LeadStatus;
  aiSummary?: string;
  notes?: string;
  convertedBookingId?: string;
  lastCallAt: string;
  createdAt: string;
  callLogs?: CallLogRecord[];
}

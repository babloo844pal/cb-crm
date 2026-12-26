import ExcelJS from 'exceljs';
import type {
  ImportPreviewRow,
  ImportRowStatus,
  PaymentMethod,
  ServiceType,
} from '../types';
import { addYearsIsoDate } from './security';

export interface ImportCatalogLocation {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  supportedServices: ServiceType[];
}

export interface ImportCatalogService {
  id: string;
  name: string;
  price: number;
  category: 'BURIAL' | 'CREMATION' | 'NAME_PLATE' | 'MAINTENANCE' | 'ADDON';
  active: boolean;
}

export interface ImportCatalogCombo {
  id: string;
  packageName: string;
  bundledServiceIds: string[];
  totalOriginalPrice: number;
  comboPrice: number;
  includesNamePlate: boolean;
  category: 'BURIAL' | 'CREMATION' | 'ALL';
  active: boolean;
}

export interface ExistingBookingFingerprint {
  receiptNo: string;
  locationId: string;
  bookingDate: string;
  customerPhone: string;
  petName: string;
  notes: string | null;
}

export interface ValidatedImportRow {
  preview: ImportPreviewRow;
  resolvedServiceIds: string[];
  resolvedComboId: string | null;
  resolvedComboName: string | null;
  subtotal: number;
  discountAmount: number;
  namePlatePrice: number;
  lineItems: {
    serviceId: string | null;
    itemName: string;
    itemCategory: string;
    quantity: number;
    unitPrice: number;
  }[];
}

const MAX_DATA_ROWS = 500;
const TEMPLATE_MAX_VALIDATION_ROW = 500;

function formatBranchDropdownOption(loc: ImportCatalogLocation): string {
  return `${loc.code} - ${loc.name}`;
}

function formatComboDropdownOption(cmb: ImportCatalogCombo): string {
  return `COMBO: ${cmb.packageName} [${cmb.id}]`;
}

function formatServiceDropdownOption(srv: ImportCatalogService): string {
  return `SERVICE: ${srv.name} [${srv.id}]`;
}

/**
 * Generates a styled Excel (.xlsx) workbook with live branch/service dropdowns,
 * date formatting, text-protected phone column, sample row, and instructions.
 */
export async function generateHistoricalImportTemplate(params: {
  locations: ImportCatalogLocation[];
  services: ImportCatalogService[];
  combos: ImportCatalogCombo[];
  isManagerLocked: boolean;
}): Promise<Buffer> {
  const { locations, services, combos, isManagerLocked } = params;
  const activeServices = services.filter((s) => s.active);
  const activeCombos = combos.filter((c) => c.active);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Peaceful Paws CRM';
  wb.created = new Date();

  // -------------------------------------------------------------------------
  // Sheet 1: Import_Data (Main Data Entry Sheet)
  // -------------------------------------------------------------------------
  const dataSheet = wb.addWorksheet('Import_Data', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns: {
    header: string;
    key: string;
    width: number;
    required: boolean;
    numFmt?: string;
  }[] = [
    { header: 'Booking Date *', key: 'bookingDate', width: 16, required: true, numFmt: 'yyyy-mm-dd' },
    { header: 'Branch *', key: 'branch', width: 32, required: true },
    { header: 'Service Type *', key: 'serviceType', width: 16, required: true },
    { header: 'Customer Name *', key: 'customerName', width: 24, required: true },
    { header: 'Phone / WhatsApp *', key: 'phone', width: 20, required: true, numFmt: '@' },
    { header: 'Pet Name *', key: 'petName', width: 18, required: true },
    { header: 'Pet Type', key: 'petType', width: 13, required: false },
    { header: 'Service / Combo Package', key: 'package', width: 42, required: false },
    { header: 'Include Name Plate?', key: 'includeNamePlate', width: 20, required: false },
    {
      header: 'Name Plate Expiry Date',
      key: 'expiryDate',
      width: 22,
      required: false,
      numFmt: 'yyyy-mm-dd',
    },
    { header: 'Amount Paid (INR)', key: 'amountPaid', width: 18, required: false, numFmt: '#,##0' },
    { header: 'Payment Method', key: 'paymentMethod', width: 20, required: false },
    { header: 'Address', key: 'address', width: 34, required: false },
    { header: 'Existing Tag Serial', key: 'tagSerial', width: 20, required: false, numFmt: '@' },
    { header: 'Old Receipt / Ref No', key: 'oldReceipt', width: 20, required: false, numFmt: '@' },
    { header: 'Notes', key: 'notes', width: 30, required: false },
  ];

  dataSheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  // Style Header Row (Row 1)
  const headerRow = dataSheet.getRow(1);
  headerRow.height = 28;
  columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col.required ? 'FF1E293B' : 'FF475569' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FF2563EB' } },
      right: { style: 'thin', color: { argb: 'FF64748B' } },
    };
  });

  // -------------------------------------------------------------------------
  // Sheet 3 (created before validations so ranges exist): Reference_Lists
  // -------------------------------------------------------------------------
  const refSheet = wb.addWorksheet('Reference_Lists');
  refSheet.columns = [
    { header: 'Valid Branches', key: 'branch', width: 38 },
    { header: 'Valid Packages & Services', key: 'pkg', width: 48 },
    { header: 'Service Types', key: 'serviceType', width: 18 },
    { header: 'Pet Types', key: 'petType', width: 16 },
    { header: 'Payment Methods', key: 'paymentMethod', width: 22 },
    { header: 'Yes / No', key: 'yesNo', width: 12 },
  ];

  const refHeader = refSheet.getRow(1);
  refHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  refHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };

  const branchOptions = locations.map(formatBranchDropdownOption);
  const packageOptions = [
    ...activeCombos.map(formatComboDropdownOption),
    ...activeServices.map(formatServiceDropdownOption),
  ];
  const serviceTypeOptions = ['BURIAL', 'CREMATION'];
  const petTypeOptions = ['Dog', 'Cat', 'Bird', 'Other'];
  const paymentMethodOptions = ['CASH', 'ONLINE_UPI', 'QR_CODE', 'WHATSAPP_PAY_LINK'];
  const yesNoOptions = ['YES', 'NO'];

  const maxRefRows = Math.max(
    branchOptions.length,
    packageOptions.length,
    serviceTypeOptions.length,
    petTypeOptions.length,
    paymentMethodOptions.length,
    yesNoOptions.length,
    1
  );

  for (let i = 0; i < maxRefRows; i++) {
    refSheet.addRow({
      branch: branchOptions[i] ?? '',
      pkg: packageOptions[i] ?? '',
      serviceType: serviceTypeOptions[i] ?? '',
      petType: petTypeOptions[i] ?? '',
      paymentMethod: paymentMethodOptions[i] ?? '',
      yesNo: yesNoOptions[i] ?? '',
    });
  }

  // Add Sample Example Row (Row 2) — automatically ignored by parser because of [EXAMPLE] prefix
  const defaultLoc = locations[0];
  const defaultServiceType: ServiceType = defaultLoc?.supportedServices?.[0] || 'BURIAL';
  const matchingCombo =
    activeCombos.find(
      (c) => c.category === defaultServiceType || c.category === 'ALL'
    ) || activeCombos[0];

  const sampleRow = dataSheet.addRow({
    bookingDate: '2025-11-15',
    branch: defaultLoc ? formatBranchDropdownOption(defaultLoc) : '',
    serviceType: defaultServiceType,
    customerName: '[EXAMPLE] Rajesh Sharma',
    phone: '+91 9876543210',
    petName: 'Bruno',
    petType: 'Dog',
    package: matchingCombo ? formatComboDropdownOption(matchingCombo) : '',
    includeNamePlate: 'YES',
    expiryDate: '2026-11-15',
    amountPaid: matchingCombo ? matchingCombo.comboPrice : 11500,
    paymentMethod: 'CASH',
    address: 'Sector 14, South City (Optional)',
    tagSerial: '',
    oldReceipt: 'OLD-REG-104',
    notes: 'Sample row — delete or overwrite; rows starting with [EXAMPLE] are auto-skipped.',
  });

  sampleRow.font = { italic: true, color: { argb: 'FF475569' } };
  sampleRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFBEB' },
  };

  // Apply cell formats & real Excel Data Validation dropdowns to Rows 2..500
  const branchEndRow = Math.max(branchOptions.length + 1, 2);
  const pkgEndRow = Math.max(packageOptions.length + 1, 2);

  for (let rowIdx = 2; rowIdx <= TEMPLATE_MAX_VALIDATION_ROW; rowIdx++) {
    const row = dataSheet.getRow(rowIdx);

    // Date formatting & validation on Col A (Booking Date) and Col J (Name Plate Expiry Date)
    const bookingDateCell = row.getCell(1);
    bookingDateCell.numFmt = 'yyyy-mm-dd';
    bookingDateCell.dataValidation = {
      type: 'date',
      operator: 'between',
      allowBlank: false,
      formulae: [new Date(2015, 0, 1), new Date(2035, 11, 31)],
      showInputMessage: true,
      promptTitle: 'Booking Date (YYYY-MM-DD)',
      prompt: 'Enter date as YYYY-MM-DD (e.g. 2025-11-15) or DD/MM/YYYY.',
      showErrorMessage: true,
      errorTitle: 'Invalid Date',
      error: 'Please enter a valid date between 2015-01-01 and 2035-12-31.',
    };

    // Col B: Branch dropdown
    row.getCell(2).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: [`Reference_Lists!$A$2:$A$${branchEndRow}`],
      showInputMessage: true,
      promptTitle: isManagerLocked ? 'Assigned Branch' : 'Select Branch',
      prompt: 'Choose a valid branch from the dropdown list.',
      showErrorMessage: true,
      errorTitle: 'Invalid Branch',
      error: 'Please pick a branch from the dropdown.',
    };

    // Col C: Service Type dropdown
    row.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['Reference_Lists!$C$2:$C$3'],
      showInputMessage: true,
      promptTitle: 'Service Type',
      prompt: 'Select BURIAL or CREMATION.',
      showErrorMessage: true,
      errorTitle: 'Invalid Service Type',
      error: 'Choose BURIAL or CREMATION.',
    };

    // Col E: Phone formatted as plain text so Excel never converts to scientific notation
    row.getCell(5).numFmt = '@';

    // Col G: Pet Type dropdown
    row.getCell(7).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['Reference_Lists!$D$2:$D$5'],
      showInputMessage: true,
      promptTitle: 'Pet Type (Optional)',
      prompt: 'Choose Dog, Cat, Bird, or Other (defaults to Dog if blank).',
    };

    // Col H: Service / Combo Package dropdown
    if (packageOptions.length > 0) {
      row.getCell(8).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`Reference_Lists!$B$2:$B$${pkgEndRow}`],
        showInputMessage: true,
        promptTitle: 'Service / Combo Package (Optional)',
        prompt: 'Pick a Combo or Service, or leave blank to use default service for Service Type.',
      };
    }

    // Col I: Include Name Plate? dropdown
    row.getCell(9).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['Reference_Lists!$F$2:$F$3'],
      showInputMessage: true,
      promptTitle: 'Include Name Plate? (Optional)',
      prompt: 'YES creates a tracked Name Plate subscription; blank auto-detects from package.',
    };

    // Col J: Name Plate Expiry Date
    const expiryCell = row.getCell(10);
    expiryCell.numFmt = 'yyyy-mm-dd';
    expiryCell.dataValidation = {
      type: 'date',
      operator: 'between',
      allowBlank: true,
      formulae: [new Date(2015, 0, 1), new Date(2045, 11, 31)],
      showInputMessage: true,
      promptTitle: 'Name Plate Expiry (Optional)',
      prompt: 'Leave blank to auto-set Booking Date + 1 Year. Or enter exact YYYY-MM-DD expiry.',
    };

    // Col K: Amount Paid (INR)
    row.getCell(11).numFmt = '#,##0';

    // Col L: Payment Method dropdown
    row.getCell(12).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['Reference_Lists!$E$2:$E$5'],
      showInputMessage: true,
      promptTitle: 'Payment Method (Optional)',
      prompt: 'Choose CASH, ONLINE_UPI, QR_CODE, or WHATSAPP_PAY_LINK (defaults to CASH).',
    };

    // Col N & O: Text formatting for Tag Serial & Old Receipt Ref
    row.getCell(14).numFmt = '@';
    row.getCell(15).numFmt = '@';
  }

  // -------------------------------------------------------------------------
  // Sheet 2: Instructions (Clear Human Guide)
  // -------------------------------------------------------------------------
  const guideSheet = wb.addWorksheet('Instructions');
  guideSheet.columns = [
    { header: 'Topic', key: 'topic', width: 28 },
    { header: 'Guidelines for Fast & Error-Free Upload', key: 'detail', width: 88 },
  ];

  const guideHeader = guideSheet.getRow(1);
  guideHeader.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  guideHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  guideHeader.height = 26;

  const instructionsRows: [string, string][] = [
    [
      'Only 6 Required Columns',
      'Fill only the dark-navy columns marked with (*): Booking Date, Branch, Service Type, Customer Name, Phone / WhatsApp, and Pet Name. All other columns are optional and use smart defaults.',
    ],
    [
      'Dropdown Lists Built-In',
      'Use the Excel dropdowns on Branch, Service Type, Pet Type, Service / Combo Package, Include Name Plate?, and Payment Method. Do not rename or delete the Reference_Lists sheet.',
    ],
    [
      'Date Format',
      'Use YYYY-MM-DD (e.g., 2025-11-15). Standard Excel date cells and DD/MM/YYYY (e.g., 15/11/2025) are also automatically understood on upload.',
    ],
    [
      'Name Plate & Expiry Auto-Sync',
      'If Include Name Plate? is YES (or your chosen Combo includes a Name Plate), the system automatically creates a QR-tagged Name Plate subscription. Leave Name Plate Expiry Date blank to auto-calculate Booking Date + 1 Year, or type an exact expiry date for already-renewed past records.',
    ],
    [
      'Amount Paid (Optional)',
      'Leave Amount Paid (INR) blank to auto-apply the current price of the chosen Package/Service. Enter a custom rupee amount if the past customer paid a different historical rate.',
    ],
    [
      'Address & Defaults',
      'Address is optional for past records (if blank, saved as "Not Provided (Historical Record)"). Pet Type defaults to Dog, Payment Method defaults to CASH.',
    ],
    [
      'Sample Row (Row 2)',
      'Row 2 in Import_Data is a sample starting with [EXAMPLE]. You may delete it, overwrite it, or leave it — any row starting with [EXAMPLE] is automatically ignored during import.',
    ],
    [
      'Safe Duplicate Protection',
      'If you re-upload the same Excel sheet later, rows matching an existing Branch + Booking Date + Phone + Pet Name (or Old Receipt Ref) are automatically flagged as DUPLICATE and skipped so records are never doubled.',
    ],
    [
      'Limits & Branch Access',
      'Up to 500 records per file (max 5 MB). Managers can only upload records for their assigned branch; Admins/Super Admins can upload for all branches.',
    ],
  ];

  for (const [topic, detail] of instructionsRows) {
    const r = guideSheet.addRow({ topic, detail });
    r.getCell(1).font = { bold: true, color: { argb: 'FF1E293B' } };
    r.getCell(2).alignment = { wrapText: true };
    r.height = 32;
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

// ============================================================================
// Parsing & Validation Engine
// ============================================================================

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return String(val).trim();
  }
  if (typeof val === 'boolean') return val ? 'YES' : 'NO';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        return Number.isNaN(val.result.getTime()) ? '' : val.result.toISOString().slice(0, 10);
      }
      return String(val.result).trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('').trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return String(val).trim();
}

/**
 * Parses Excel Date objects, Excel serial numbers, YYYY-MM-DD, DD/MM/YYYY, or DD-MM-YYYY into YYYY-MM-DD.
 */
export function parseFlexibleIsoDate(cell: ExcelJS.Cell): string | null {
  const val = cell.value;
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    if (y >= 2000 && y <= 2050) return `${y}-${m}-${d}`;
    return null;
  }

  // Excel serial date number (e.g., 45976)
  if (typeof val === 'number' && Number.isFinite(val) && val > 25000 && val < 90000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const dt = new Date(excelEpoch + Math.round(val) * 86_400_000);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }

  const raw = extractCellText(cell);
  if (!raw) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return validateCalendarDate(y, m, d);
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian standard)
  const dmyMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    return validateCalendarDate(y, m, d);
  }

  return null;
}

function validateCalendarDate(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2050 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function normalizePhone(raw: string): { display: string; digits: string; valid: boolean } {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const digits = cleaned.replace(/[^0-9]/g, '');

  if (digits.length === 10) {
    return { display: `+91 ${digits}`, digits, valid: true };
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return { display: `+91 ${digits.slice(2)}`, digits: digits.slice(2), valid: true };
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return { display: cleaned.startsWith('+') ? cleaned : `+${digits}`, digits, valid: true };
  }
  return { display: cleaned, digits, valid: false };
}

function makeDedupKey(
  locationId: string,
  bookingDate: string,
  phoneDigits: string,
  petName: string
): string {
  const last10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
  return `${locationId}|${bookingDate}|${last10}|${petName.trim().toLowerCase()}`;
}

function parsePaymentMethod(raw: string): PaymentMethod | null {
  const norm = raw.trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (!norm) return 'CASH';
  if (norm === 'CASH' || norm === 'COUNTER' || norm === 'CASH_COUNTER') return 'CASH';
  if (norm === 'ONLINE_UPI' || norm === 'UPI' || norm === 'ONLINE' || norm === 'BANK_UPI') {
    return 'ONLINE_UPI';
  }
  if (norm === 'QR_CODE' || norm === 'QR' || norm === 'SCAN') return 'QR_CODE';
  if (norm === 'WHATSAPP_PAY_LINK' || norm === 'WHATSAPP' || norm === 'WHATSAPP_PAY') {
    return 'WHATSAPP_PAY_LINK';
  }
  return null;
}

function parsePetType(raw: string): 'Dog' | 'Cat' | 'Bird' | 'Other' | null {
  const norm = raw.trim().toLowerCase();
  if (!norm) return 'Dog';
  if (norm === 'dog' || norm === 'puppy') return 'Dog';
  if (norm === 'cat' || norm === 'kitten') return 'Cat';
  if (norm === 'bird' || norm === 'parrot') return 'Bird';
  if (norm === 'other' || norm === 'rabbit' || norm === 'hamster' || norm === 'pet') return 'Other';
  return null;
}

function parseYesNo(raw: string): boolean | null {
  const norm = raw.trim().toLowerCase();
  if (!norm) return null;
  if (norm === 'yes' || norm === 'y' || norm === 'true' || norm === '1') return true;
  if (norm === 'no' || norm === 'n' || norm === 'false' || norm === '0') return false;
  return null;
}

export async function parseAndValidateImportWorkbook(params: {
  buffer: Buffer;
  locations: ImportCatalogLocation[];
  services: ImportCatalogService[];
  combos: ImportCatalogCombo[];
  existingBookings: ExistingBookingFingerprint[];
  existingTagSerials: Set<string>;
  restrictedLocationId: string | null; // non-null for MANAGER
}): Promise<{
  validatedRows: ValidatedImportRow[];
  summary: {
    totalRows: number;
    validRows: number;
    duplicateRows: number;
    errorRows: number;
    namePlatesCount: number;
    totalAmount: number;
  };
}> {
  const {
    buffer,
    locations,
    services,
    combos,
    existingBookings,
    existingTagSerials,
    restrictedLocationId,
  } = params;

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);

  const sheet =
    wb.getWorksheet('Import_Data') ||
    wb.worksheets.find(
      (ws) => ws.name !== 'Instructions' && ws.name !== 'Reference_Lists'
    ) ||
    wb.worksheets[0];

  if (!sheet) {
    throw new Error('Excel workbook does not contain any readable worksheet.');
  }

  // Build flexible column index map from Row 1 headers
  const headerRow = sheet.getRow(1);
  const colMap: Record<string, number> = {};
  headerRow.eachCell((cell, colNumber) => {
    const key = normalizeHeaderKey(extractCellText(cell));
    if (!key) return;
    if (key.includes('booking date') || key === 'date') colMap.bookingDate = colNumber;
    else if (key === 'branch' || key.includes('branch code') || key.includes('location')) {
      colMap.branch = colNumber;
    } else if (key.includes('service type')) colMap.serviceType = colNumber;
    else if (key.includes('customer name') || key === 'owner name' || key === 'customer') {
      colMap.customerName = colNumber;
    } else if (key.includes('phone') || key.includes('whatsapp') || key.includes('mobile')) {
      colMap.phone = colNumber;
    } else if (key.includes('pet name')) colMap.petName = colNumber;
    else if (key.includes('pet type') || key.includes('species')) colMap.petType = colNumber;
    else if (key.includes('package') || key === 'service' || key.includes('combo')) {
      colMap.package = colNumber;
    } else if (key.includes('include name plate') || key === 'name plate') {
      colMap.includeNamePlate = colNumber;
    } else if (key.includes('expiry')) colMap.expiryDate = colNumber;
    else if (key.includes('amount') || key.includes('price') || key.includes('paid')) {
      colMap.amountPaid = colNumber;
    } else if (key.includes('payment')) colMap.paymentMethod = colNumber;
    else if (key.includes('address')) colMap.address = colNumber;
    else if (key.includes('tag') || key.includes('serial')) colMap.tagSerial = colNumber;
    else if (key.includes('receipt') || key.includes('ref')) colMap.oldReceipt = colNumber;
    else if (key.includes('note') || key.includes('remark')) colMap.notes = colNumber;
  });

  if (
    !colMap.bookingDate ||
    !colMap.branch ||
    !colMap.serviceType ||
    !colMap.customerName ||
    !colMap.phone ||
    !colMap.petName
  ) {
    throw new Error(
      'Missing required column headers. Please download and use the official Sample Excel Template.'
    );
  }

  // Build fast lookup maps
  const locByCode = new Map<string, ImportCatalogLocation>();
  const locByName = new Map<string, ImportCatalogLocation>();
  const locByDropdown = new Map<string, ImportCatalogLocation>();
  for (const loc of locations) {
    locByCode.set(loc.code.toUpperCase(), loc);
    locByName.set(loc.name.toLowerCase(), loc);
    locByDropdown.set(formatBranchDropdownOption(loc).toLowerCase(), loc);
  }

  const activeServices = services.filter((s) => s.active);
  const serviceById = new Map(services.map((s) => [s.id.toUpperCase(), s]));
  const comboById = new Map(combos.map((c) => [c.id.toUpperCase(), c]));
  const defaultNamePlateSrv =
    activeServices.find((s) => s.category === 'NAME_PLATE') ||
    services.find((s) => s.category === 'NAME_PLATE');

  // Existing duplicate fingerprints from MySQL
  const existingDedupMap = new Map<string, string>();
  const existingOldReceipts = new Set<string>();
  for (const b of existingBookings) {
    const digits = b.customerPhone.replace(/[^0-9]/g, '');
    const key = makeDedupKey(b.locationId, b.bookingDate, digits, b.petName);
    existingDedupMap.set(key, b.receiptNo);
    if (b.notes) {
      const m = b.notes.match(/Old Ref:\s*([^•\n]+)/i);
      if (m?.[1]) {
        existingOldReceipts.add(`${b.locationId}|${m[1].trim().toLowerCase()}`);
      }
    }
  }

  const seenInSheetKeys = new Map<string, number>();
  const seenInSheetTags = new Map<string, number>();
  const seenInSheetOldRefs = new Map<string, number>();

  const validatedRows: ValidatedImportRow[] = [];
  let dataRowCount = 0;

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);

    // Check if row is completely blank across all mapped columns
    const allBlank = Object.values(colMap).every(
      (colIdx) => extractCellText(row.getCell(colIdx)) === ''
    );
    if (allBlank) continue;

    const rawCustomerName = extractCellText(row.getCell(colMap.customerName));
    // Auto-skip sample example rows
    if (rawCustomerName.toUpperCase().startsWith('[EXAMPLE')) {
      continue;
    }

    dataRowCount++;
    if (dataRowCount > MAX_DATA_ROWS) {
      throw new Error(
        `Maximum ${MAX_DATA_ROWS} rows allowed per upload. Please split your sheet into smaller batches.`
      );
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Booking Date *
    const bookingDate = parseFlexibleIsoDate(row.getCell(colMap.bookingDate));
    if (!bookingDate) {
      errors.push('Booking Date is required (use YYYY-MM-DD or DD/MM/YYYY).');
    }

    // 2. Branch *
    const rawBranch = extractCellText(row.getCell(colMap.branch));
    let matchedLoc: ImportCatalogLocation | undefined;
    if (rawBranch) {
      matchedLoc =
        locByDropdown.get(rawBranch.toLowerCase()) ||
        locByCode.get(rawBranch.toUpperCase()) ||
        locByName.get(rawBranch.toLowerCase()) ||
        locByCode.get(rawBranch.split(' - ')[0]?.trim().toUpperCase() || '');
    }
    if (!matchedLoc) {
      errors.push(
        rawBranch
          ? `Unknown Branch "${rawBranch}". Please choose from the dropdown.`
          : 'Branch is required.'
      );
    } else if (restrictedLocationId && matchedLoc.id !== restrictedLocationId) {
      errors.push(
        `Managers can only import records for their assigned branch (found "${matchedLoc.name}").`
      );
    }

    // 3. Service Type *
    const rawServiceType = extractCellText(row.getCell(colMap.serviceType)).toUpperCase();
    const serviceType: ServiceType | null =
      rawServiceType === 'BURIAL' || rawServiceType === 'CREMATION'
        ? (rawServiceType as ServiceType)
        : null;
    if (!serviceType) {
      errors.push('Service Type must be BURIAL or CREMATION.');
    } else if (matchedLoc && !matchedLoc.supportedServices.includes(serviceType)) {
      errors.push(
        `${matchedLoc.name} does not support ${serviceType} services (supports: ${matchedLoc.supportedServices.join(', ')}).`
      );
    }

    // 4. Customer Name *
    if (!rawCustomerName || rawCustomerName.length < 2) {
      errors.push('Customer Name is required (min 2 characters).');
    }

    // 5. Phone / WhatsApp *
    const rawPhone = extractCellText(row.getCell(colMap.phone));
    const phoneInfo = normalizePhone(rawPhone);
    if (!rawPhone || !phoneInfo.valid) {
      errors.push('Valid Phone / WhatsApp number is required (10-digit mobile or +91 format).');
    }

    // 6. Pet Name *
    const rawPetName = extractCellText(row.getCell(colMap.petName));
    if (!rawPetName) {
      errors.push('Pet Name is required.');
    }

    // 7. Pet Type (Optional -> defaults to Dog)
    const rawPetType = colMap.petType ? extractCellText(row.getCell(colMap.petType)) : '';
    const petType = parsePetType(rawPetType);
    if (!petType) {
      errors.push(`Invalid Pet Type "${rawPetType}". Choose Dog, Cat, Bird, or Other.`);
    }

    // 8. Payment Method (Optional -> defaults to CASH)
    const rawPayment = colMap.paymentMethod
      ? extractCellText(row.getCell(colMap.paymentMethod))
      : '';
    const paymentMethod = parsePaymentMethod(rawPayment);
    if (!paymentMethod) {
      errors.push(
        `Invalid Payment Method "${rawPayment}". Choose CASH, ONLINE_UPI, QR_CODE, or WHATSAPP_PAY_LINK.`
      );
    }

    // 9. Package / Service Resolution (Optional)
    const rawPackage = colMap.package ? extractCellText(row.getCell(colMap.package)) : '';
    let matchedCombo: ImportCatalogCombo | undefined;
    let matchedService: ImportCatalogService | undefined;

    if (rawPackage) {
      const bracketId = rawPackage.match(/\[([A-Za-z0-9_-]+)\]\s*$/)?.[1]?.toUpperCase();
      if (bracketId) {
        matchedCombo = comboById.get(bracketId);
        matchedService = serviceById.get(bracketId);
      }
      if (!matchedCombo && !matchedService) {
        matchedCombo =
          comboById.get(rawPackage.toUpperCase()) ||
          combos.find((c) => c.packageName.toLowerCase() === rawPackage.toLowerCase());
      }
      if (!matchedCombo && !matchedService) {
        matchedService =
          serviceById.get(rawPackage.toUpperCase()) ||
          services.find((s) => s.name.toLowerCase() === rawPackage.toLowerCase());
      }

      if (!matchedCombo && !matchedService) {
        errors.push(`Unknown Service / Combo Package "${rawPackage}". Pick from the dropdown.`);
      }
    }

    // Check package compatibility with serviceType
    if (serviceType && matchedCombo) {
      if (
        (serviceType === 'BURIAL' && matchedCombo.category === 'CREMATION') ||
        (serviceType === 'CREMATION' && matchedCombo.category === 'BURIAL')
      ) {
        errors.push(
          `Combo "${matchedCombo.packageName}" is for ${matchedCombo.category}, not ${serviceType}.`
        );
      }
    }
    if (serviceType && matchedService) {
      if (serviceType === 'BURIAL' && matchedService.category === 'CREMATION') {
        errors.push(`Service "${matchedService.name}" cannot be used for a BURIAL record.`);
      }
      if (
        serviceType === 'CREMATION' &&
        (matchedService.category === 'BURIAL' || matchedService.category === 'MAINTENANCE')
      ) {
        errors.push(`Service "${matchedService.name}" cannot be used for a CREMATION record.`);
      }
    }

    // 10. Include Name Plate? (Optional)
    const rawIncludeNP = colMap.includeNamePlate
      ? extractCellText(row.getCell(colMap.includeNamePlate))
      : '';
    const parsedIncludeNP = parseYesNo(rawIncludeNP);
    if (rawIncludeNP && parsedIncludeNP === null) {
      errors.push(`Include Name Plate? must be YES or NO (found "${rawIncludeNP}").`);
    }

    const packageImpliesNamePlate = Boolean(
      matchedCombo?.includesNamePlate || matchedService?.category === 'NAME_PLATE'
    );
    const hasNamePlate = parsedIncludeNP !== null ? parsedIncludeNP : packageImpliesNamePlate;

    // 11. Name Plate Expiry Date (Optional -> auto Booking Date + 1 Year if hasNamePlate)
    const rawExpiryText = colMap.expiryDate ? extractCellText(row.getCell(colMap.expiryDate)) : '';
    let namePlateExpiryDate: string | undefined;
    if (hasNamePlate) {
      if (rawExpiryText) {
        const parsedExp = parseFlexibleIsoDate(row.getCell(colMap.expiryDate));
        if (!parsedExp) {
          errors.push('Name Plate Expiry Date must be a valid date (YYYY-MM-DD or DD/MM/YYYY).');
        } else if (bookingDate && parsedExp < bookingDate) {
          errors.push('Name Plate Expiry Date cannot be earlier than the Booking Date.');
        } else {
          namePlateExpiryDate = parsedExp;
        }
      } else if (bookingDate) {
        namePlateExpiryDate = addYearsIsoDate(bookingDate, 1);
      }
    }

    // 12. Existing Tag Serial (Optional)
    const rawTagSerial = colMap.tagSerial
      ? extractCellText(row.getCell(colMap.tagSerial)).toUpperCase()
      : '';
    if (rawTagSerial) {
      if (rawTagSerial.length < 3 || rawTagSerial.length > 64) {
        errors.push('Existing Tag Serial must be between 3 and 64 characters.');
      } else if (existingTagSerials.has(rawTagSerial)) {
        errors.push(`Tag Serial "${rawTagSerial}" already exists in the system.`);
      } else if (seenInSheetTags.has(rawTagSerial)) {
        errors.push(
          `Duplicate Tag Serial "${rawTagSerial}" (already used on row ${seenInSheetTags.get(rawTagSerial)}).`
        );
      } else {
        seenInSheetTags.set(rawTagSerial, rowNumber);
      }
    }

    // 13. Build line items & resolve pricing
    const effectiveServiceType: ServiceType = serviceType || 'BURIAL';
    const namePlatePrice = defaultNamePlateSrv?.price ?? 5000;
    const lineItems: ValidatedImportRow['lineItems'] = [];
    let resolvedServiceIds: string[] = [];
    let resolvedComboId: string | null = null;
    let resolvedComboName: string | null = null;
    let defaultSubtotal = 0;
    let defaultTotal = 0;
    let packageLabel = '';

    if (matchedCombo) {
      resolvedComboId = matchedCombo.id;
      resolvedComboName = matchedCombo.packageName;
      packageLabel = matchedCombo.packageName;
      resolvedServiceIds = [...matchedCombo.bundledServiceIds];
      const bundled = resolvedServiceIds
        .map((id) => serviceById.get(id.toUpperCase()))
        .filter((s): s is ImportCatalogService => Boolean(s));

      if (bundled.length > 0) {
        for (const srv of bundled) {
          lineItems.push({
            serviceId: srv.id,
            itemName: srv.name,
            itemCategory: srv.category,
            quantity: 1,
            unitPrice: srv.price,
          });
          defaultSubtotal += srv.price;
        }
      } else {
        defaultSubtotal = matchedCombo.totalOriginalPrice || matchedCombo.comboPrice;
        lineItems.push({
          serviceId: matchedCombo.id,
          itemName: matchedCombo.packageName,
          itemCategory: effectiveServiceType,
          quantity: 1,
          unitPrice: defaultSubtotal,
        });
      }
      defaultTotal = matchedCombo.comboPrice;

      // If user explicitly turned ON Name Plate on a combo that didn't bundle one
      if (hasNamePlate && !matchedCombo.includesNamePlate && defaultNamePlateSrv) {
        resolvedServiceIds.push(defaultNamePlateSrv.id);
        lineItems.push({
          serviceId: defaultNamePlateSrv.id,
          itemName: defaultNamePlateSrv.name,
          itemCategory: 'NAME_PLATE',
          quantity: 1,
          unitPrice: defaultNamePlateSrv.price,
        });
        defaultSubtotal += defaultNamePlateSrv.price;
        defaultTotal += defaultNamePlateSrv.price;
      }
    } else if (matchedService) {
      packageLabel = matchedService.name;
      resolvedServiceIds = [matchedService.id];
      lineItems.push({
        serviceId: matchedService.id,
        itemName: matchedService.name,
        itemCategory: matchedService.category,
        quantity: 1,
        unitPrice: matchedService.price,
      });
      defaultSubtotal = matchedService.price;
      defaultTotal = matchedService.price;

      if (
        hasNamePlate &&
        matchedService.category !== 'NAME_PLATE' &&
        defaultNamePlateSrv
      ) {
        resolvedServiceIds.push(defaultNamePlateSrv.id);
        lineItems.push({
          serviceId: defaultNamePlateSrv.id,
          itemName: defaultNamePlateSrv.name,
          itemCategory: 'NAME_PLATE',
          quantity: 1,
          unitPrice: defaultNamePlateSrv.price,
        });
        defaultSubtotal += defaultNamePlateSrv.price;
        defaultTotal += defaultNamePlateSrv.price;
      }
    } else {
      // Auto-select default service for the Service Type when Package column is left blank
      const defaultMainSrv =
        activeServices.find((s) => s.category === effectiveServiceType) ||
        services.find((s) => s.category === effectiveServiceType);

      if (defaultMainSrv) {
        resolvedServiceIds.push(defaultMainSrv.id);
        lineItems.push({
          serviceId: defaultMainSrv.id,
          itemName: defaultMainSrv.name,
          itemCategory: defaultMainSrv.category,
          quantity: 1,
          unitPrice: defaultMainSrv.price,
        });
        defaultSubtotal += defaultMainSrv.price;
        defaultTotal += defaultMainSrv.price;
        packageLabel = defaultMainSrv.name;
      } else {
        packageLabel =
          effectiveServiceType === 'CREMATION'
            ? 'Historical Cremation Service'
            : 'Historical Burial Service';
        lineItems.push({
          serviceId: null,
          itemName: packageLabel,
          itemCategory: effectiveServiceType,
          quantity: 1,
          unitPrice: 0,
        });
      }

      if (hasNamePlate && defaultNamePlateSrv) {
        resolvedServiceIds.push(defaultNamePlateSrv.id);
        lineItems.push({
          serviceId: defaultNamePlateSrv.id,
          itemName: defaultNamePlateSrv.name,
          itemCategory: 'NAME_PLATE',
          quantity: 1,
          unitPrice: defaultNamePlateSrv.price,
        });
        defaultSubtotal += defaultNamePlateSrv.price;
        defaultTotal += defaultNamePlateSrv.price;
        packageLabel = `${packageLabel} + Name Plate`;
      }
    }

    // 14. Amount Paid (Optional override)
    const rawAmountText = colMap.amountPaid
      ? extractCellText(row.getCell(colMap.amountPaid)).replace(/[₹,\s]/g, '')
      : '';
    let finalAmount = defaultTotal;
    if (rawAmountText !== '') {
      const parsedAmt = Number(rawAmountText);
      if (!Number.isFinite(parsedAmt) || parsedAmt < 0 || parsedAmt > 10_000_000) {
        errors.push(`Amount Paid must be a valid whole number (found "${rawAmountText}").`);
      } else {
        finalAmount = Math.round(parsedAmt);
      }
    } else if (finalAmount <= 0) {
      errors.push('Amount Paid (INR) is required when no priced package is selected.');
    }

    // Align subtotal/discount cleanly if historical amount differs from current catalog rate
    let finalSubtotal = defaultSubtotal;
    let finalDiscount = 0;
    if (finalAmount <= defaultSubtotal) {
      finalDiscount = defaultSubtotal - finalAmount;
    } else {
      // Historical paid amount higher than catalog -> adjust single/main line item cleanly
      finalSubtotal = finalAmount;
      finalDiscount = 0;
      if (lineItems.length === 1) {
        lineItems[0].unitPrice = finalAmount;
      } else {
        lineItems.push({
          serviceId: null,
          itemName: 'Historical Tariff Adjustment',
          itemCategory: 'ADDON',
          quantity: 1,
          unitPrice: finalAmount - defaultSubtotal,
        });
      }
    }

    // 15. Optional Address, Old Receipt Ref, Notes
    const rawAddress = colMap.address ? extractCellText(row.getCell(colMap.address)) : '';
    const address = rawAddress || 'Not Provided (Historical Record)';
    const oldReceiptRef = colMap.oldReceipt
      ? extractCellText(row.getCell(colMap.oldReceipt)).slice(0, 64)
      : '';
    const rawNotes = colMap.notes ? extractCellText(row.getCell(colMap.notes)).slice(0, 350) : '';

    // 16. Duplicate Detection (against MySQL and earlier rows in this Excel file)
    let isDuplicate = false;
    if (errors.length === 0 && matchedLoc && bookingDate && phoneInfo.valid && rawPetName) {
      const dedupKey = makeDedupKey(matchedLoc.id, bookingDate, phoneInfo.digits, rawPetName);
      const oldRefKey = oldReceiptRef
        ? `${matchedLoc.id}|${oldReceiptRef.toLowerCase()}`
        : '';

      if (existingDedupMap.has(dedupKey)) {
        isDuplicate = true;
        warnings.push(
          `Already synced in system (Receipt #${existingDedupMap.get(dedupKey)}). Will be skipped.`
        );
      } else if (oldRefKey && existingOldReceipts.has(oldRefKey)) {
        isDuplicate = true;
        warnings.push(
          `Old Receipt Ref "${oldReceiptRef}" was already imported for this branch. Will be skipped.`
        );
      } else if (seenInSheetKeys.has(dedupKey)) {
        isDuplicate = true;
        warnings.push(
          `Duplicate of row ${seenInSheetKeys.get(dedupKey)} inside this Excel file. Will be skipped.`
        );
      } else if (oldRefKey && seenInSheetOldRefs.has(oldRefKey)) {
        isDuplicate = true;
        warnings.push(
          `Duplicate Old Receipt Ref "${oldReceiptRef}" (already on row ${seenInSheetOldRefs.get(oldRefKey)}). Will be skipped.`
        );
      } else {
        seenInSheetKeys.set(dedupKey, rowNumber);
        if (oldRefKey) seenInSheetOldRefs.set(oldRefKey, rowNumber);
      }
    }

    const status: ImportRowStatus =
      errors.length > 0 ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    validatedRows.push({
      preview: {
        rowNumber,
        status,
        errors,
        warnings,
        bookingDate: bookingDate || extractCellText(row.getCell(colMap.bookingDate)),
        locationId: matchedLoc?.id || '',
        locationCode: matchedLoc?.code || rawBranch,
        locationName: matchedLoc?.name || rawBranch || 'Unknown Branch',
        serviceType: effectiveServiceType,
        customerName: rawCustomerName,
        customerPhone: phoneInfo.display || rawPhone,
        petName: rawPetName,
        petType: petType || 'Dog',
        packageLabel,
        hasNamePlate,
        namePlateExpiryDate,
        existingTagSerial: rawTagSerial || undefined,
        totalAmount: finalAmount,
        paymentMethod: paymentMethod || 'CASH',
        address,
        oldReceiptRef: oldReceiptRef || undefined,
        notes: rawNotes || undefined,
      },
      resolvedServiceIds,
      resolvedComboId,
      resolvedComboName,
      subtotal: finalSubtotal,
      discountAmount: finalDiscount,
      namePlatePrice,
      lineItems,
    });
  }

  let validRows = 0;
  let duplicateRows = 0;
  let errorRows = 0;
  let namePlatesCount = 0;
  let totalAmount = 0;

  for (const r of validatedRows) {
    if (r.preview.status === 'VALID') {
      validRows++;
      totalAmount += r.preview.totalAmount;
      if (r.preview.hasNamePlate) namePlatesCount++;
    } else if (r.preview.status === 'DUPLICATE') {
      duplicateRows++;
    } else {
      errorRows++;
    }
  }

  return {
    validatedRows,
    summary: {
      totalRows: validatedRows.length,
      validRows,
      duplicateRows,
      errorRows,
      namePlatesCount,
      totalAmount,
    },
  };
}

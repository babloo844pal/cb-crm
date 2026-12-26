'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Tag,
  Upload,
  X,
  AlertTriangle,
} from 'lucide-react';
import type {
  AppUser,
  ImportCommitResponse,
  ImportRowStatus,
  ImportValidationResponse,
  Location,
} from '../lib/types';
import { isAdminRole } from '../lib/types';
import { apiClient } from '../lib/apiClient';

interface ExcelBulkImportProps {
  currentUser: AppUser;
  locations: Location[];
  onImportComplete: () => Promise<void>;
  setActiveTab: (tab: string) => void;
}

type StatusFilter = 'ALL' | ImportRowStatus;

export const ExcelBulkImport: React.FC<ExcelBulkImportProps> = ({
  currentUser,
  locations,
  onImportComplete,
  setActiveTab,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const [previewResult, setPreviewResult] = useState<ImportValidationResponse | null>(null);
  const [commitResult, setCommitResult] = useState<ImportCommitResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [skipErrorsConfirmed, setSkipErrorsConfirmed] = useState(false);

  const isAdmin = isAdminRole(currentUser.role);
  const assignedBranch = locations.find((l) => l.id === currentUser.assignedLocationId);

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/import/template', {
        method: 'GET',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(
          typeof errPayload.error === 'string'
            ? errPayload.error
            : 'Unable to download sample Excel sheet.'
        );
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const filename =
        filenameMatch?.[1] || 'Peaceful_Paws_Historical_Import_Template.xlsx';

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to download Excel template.'
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const runPreviewValidation = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setErrorMessage('Please upload an Excel (.xlsx) file based on the sample template.');
      return;
    }

    setSelectedFile(file);
    setValidating(true);
    setErrorMessage(null);
    setPreviewResult(null);
    setCommitResult(null);
    setStatusFilter('ALL');
    setSkipErrorsConfirmed(false);

    try {
      const res = await apiClient.previewExcelImport(file);
      setPreviewResult(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not validate the uploaded Excel file.'
      );
    } finally {
      setValidating(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void runPreviewValidation(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void runPreviewValidation(file);
    }
  };

  const handleCommitSync = async () => {
    if (!selectedFile || !previewResult || committing) return;
    if (previewResult.summary.validRows === 0) return;
    if (previewResult.summary.errorRows > 0 && !skipErrorsConfirmed) return;

    setCommitting(true);
    setErrorMessage(null);
    try {
      const res = await apiClient.commitExcelImport(selectedFile, {
        skipErrors: skipErrorsConfirmed,
      });
      setCommitResult(res);
      setPreviewResult(null);
      await onImportComplete();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to sync records into the database.'
      );
    } finally {
      setCommitting(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewResult(null);
    setCommitResult(null);
    setErrorMessage(null);
    setStatusFilter('ALL');
    setSkipErrorsConfirmed(false);
  };

  const filteredPreviewRows = previewResult
    ? previewResult.rows.filter((r) => statusFilter === 'ALL' || r.status === statusFilter)
    : [];

  const canCommit =
    Boolean(selectedFile) &&
    Boolean(previewResult) &&
    (previewResult?.summary.validRows ?? 0) > 0 &&
    ((previewResult?.summary.errorRows ?? 0) === 0 || skipErrorsConfirmed) &&
    !committing;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-blue-200 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Historical Data Import &amp; Sync
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Download the pre-formatted Excel sheet with dropdowns, fill past customer records, validate every row, and sync directly into Bookings, Bills &amp; Name Plate Subscriptions.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center space-x-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569] self-start md:self-center shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>
            {isAdmin
              ? `Global Scope (${locations.length} branches)`
              : `Branch Locked: ${assignedBranch?.name || 'Assigned Branch'}`}
          </span>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-4 text-xs flex items-start justify-between gap-3"
        >
          <div className="flex items-start space-x-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold leading-relaxed">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step 1 & Step 2 Side-by-Side Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Step 1: Download Sample Excel Template */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] border border-blue-200 px-2.5 py-1 rounded-full">
                Step 1 · Template
              </span>
              <span className="text-[11px] font-mono text-[#64748B]">.xlsx format</span>
            </div>

            <div>
              <h3 className="text-base font-bold text-[#1E293B]">
                Download Sample Excel Sheet
              </h3>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                Generated live from your current Branches, Services &amp; Combo Packages with built-in Excel dropdowns and date validation.
              </p>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#1E293B]">Only 6 fields are required:</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Booking Date',
                  'Branch (Dropdown)',
                  'Service Type (Dropdown)',
                  'Customer Name',
                  'Phone / WhatsApp',
                  'Pet Name',
                ].map((col) => (
                  <span
                    key={col}
                    className="px-2 py-0.5 rounded-md bg-white border border-[#CBD5E1] text-[11px] font-semibold text-[#1E293B]"
                  >
                    {col}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-[#64748B] pt-1 leading-relaxed">
                Optional dropdowns &amp; defaults: Pet Type (Dog), Service/Combo Package, Name Plate &amp; Expiry (auto +1 yr), Amount (auto tariff or custom), Payment Method (Cash), and Address.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={downloadingTemplate}
            onClick={() => void handleDownloadTemplate()}
            className="w-full min-h-[46px] px-4 py-2.5 bg-[#1E293B] hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl font-bold text-xs transition-colors inline-flex items-center justify-center space-x-2 cursor-pointer shadow-xs"
          >
            {downloadingTemplate ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating Live Excel Template...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download Sample Excel Sheet (.xlsx)</span>
              </>
            )}
          </button>
        </div>

        {/* Step 2: Upload & Validate Updated Excel File */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              Step 2 · Upload &amp; Validate
            </span>
            {selectedFile && (
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-[#64748B] hover:text-[#1E293B] inline-flex items-center space-x-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Choose another file</span>
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !validating && !committing && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (!validating && !committing) fileInputRef.current?.click();
              }
            }}
            className={`flex-1 min-h-[190px] border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-[#2563EB] bg-[#EFF6FF]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40'
            }`}
          >
            {validating ? (
              <div className="space-y-2.5">
                <Loader2 className="w-8 h-8 animate-spin text-[#2563EB] mx-auto" />
                <p className="text-sm font-bold text-[#1E293B]">
                  Reading &amp; validating Excel records...
                </p>
                <p className="text-xs text-[#64748B]">
                  Checking dates, branches, packages, tag serials, and duplicates
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-w-md">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center mx-auto shadow-2xs text-[#2563EB]">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1E293B]">
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : 'Drop your updated Excel (.xlsx) file here'}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">
                    or click to browse · Up to 500 records per file (max 5 MB)
                  </p>
                </div>
                <span className="inline-block text-[11px] font-semibold text-[#2563EB] bg-white border border-blue-200 px-3 py-1 rounded-lg">
                  Nothing is saved until you review the validation preview
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 3: Validation Preview & Confirm Sync */}
      {previewResult && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs space-y-0">
          {/* Preview Header & Summary Strip */}
          <div className="p-5 sm:p-6 border-b border-[#E2E8F0] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-[#2563EB]">Step 3 · Review &amp; Sync</span>
                <h3 className="text-base font-bold text-[#1E293B] mt-0.5">
                  Validation Report — {previewResult.fileName}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] px-3 py-1.5 rounded-xl">
                  Ready Value: ₹{previewResult.summary.totalAmount.toLocaleString('en-IN')}
                </span>
                <span className="text-xs font-semibold bg-[#EFF6FF] border border-blue-200 text-[#2563EB] px-3 py-1.5 rounded-xl inline-flex items-center space-x-1">
                  <Tag className="w-3.5 h-3.5" />
                  <span>{previewResult.summary.namePlatesCount} Name Plates</span>
                </span>
              </div>
            </div>

            {/* 4 Validation KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  id: 'ALL' as StatusFilter,
                  label: 'Total Rows',
                  count: previewResult.summary.totalRows,
                  tone: 'border-[#E2E8F0] text-[#1E293B]',
                },
                {
                  id: 'VALID' as StatusFilter,
                  label: 'Ready to Sync',
                  count: previewResult.summary.validRows,
                  tone: 'border-emerald-200 bg-emerald-50/50 text-emerald-800',
                },
                {
                  id: 'DUPLICATE' as StatusFilter,
                  label: 'Duplicates (Skipped)',
                  count: previewResult.summary.duplicateRows,
                  tone: 'border-amber-200 bg-amber-50/50 text-amber-800',
                },
                {
                  id: 'ERROR' as StatusFilter,
                  label: 'Errors (Fix Needed)',
                  count: previewResult.summary.errorRows,
                  tone: 'border-rose-200 bg-rose-50/50 text-rose-800',
                },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setStatusFilter(card.id)}
                  className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${card.tone} ${
                    statusFilter === card.id ? 'ring-2 ring-[#2563EB]' : ''
                  }`}
                >
                  <span className="text-[11px] font-semibold opacity-80 block">{card.label}</span>
                  <span className="text-2xl font-extrabold font-mono mt-1 block">
                    {card.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Preview Rows Table */}
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0] sticky top-0 z-10">
                <tr>
                  <th className="p-3.5">Row</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Date &amp; Branch</th>
                  <th className="p-3.5">Customer &amp; Phone</th>
                  <th className="p-3.5">Pet &amp; Service</th>
                  <th className="p-3.5">Package &amp; Name Plate</th>
                  <th className="p-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredPreviewRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={
                      row.status === 'ERROR'
                        ? 'bg-rose-50/40'
                        : row.status === 'DUPLICATE'
                        ? 'bg-amber-50/30'
                        : 'hover:bg-[#F8FAFC]'
                    }
                  >
                    <td className="p-3.5 font-mono font-bold text-[#475569]">#{row.rowNumber}</td>

                    <td className="p-3.5 align-top">
                      <span
                        className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.status === 'VALID'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : row.status === 'DUPLICATE'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        <span>
                          {row.status === 'VALID'
                            ? 'Valid'
                            : row.status === 'DUPLICATE'
                            ? 'Duplicate'
                            : 'Error'}
                        </span>
                      </span>
                      {row.errors.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[11px] text-rose-700 font-medium max-w-xs">
                          {row.errors.map((err, i) => (
                            <li key={i}>• {err}</li>
                          ))}
                        </ul>
                      )}
                      {row.warnings.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[11px] text-amber-800 font-medium max-w-xs">
                          {row.warnings.map((w, i) => (
                            <li key={i}>• {w}</li>
                          ))}
                        </ul>
                      )}
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-mono font-bold text-[#1E293B]">
                        {row.bookingDate || '—'}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate max-w-[160px]">
                        {row.locationName}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-bold text-[#1E293B]">{row.customerName || '—'}</div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {row.customerPhone || '—'}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-bold text-[#1E293B]">
                        {row.petName || '—'}{' '}
                        <span className="font-normal text-[#64748B]">({row.petType})</span>
                      </div>
                      <div className="text-[10px] font-mono font-bold text-[#2563EB]">
                        {row.serviceType}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-semibold text-[#1E293B] max-w-[200px] truncate">
                        {row.packageLabel || 'Standard'}
                      </div>
                      {row.hasNamePlate ? (
                        <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          Name Plate · Exp: <span className="font-mono">{row.namePlateExpiryDate}</span>
                          {row.existingTagSerial ? ` (${row.existingTagSerial})` : ''}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#64748B] mt-0.5">No Name Plate</div>
                      )}
                    </td>

                    <td className="p-3.5 align-top text-right">
                      <div className="font-mono font-bold text-[#1E293B]">
                        ₹{row.totalAmount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-[#64748B] font-mono">
                        {row.paymentMethod}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Commit Action Footer */}
          <div className="p-5 sm:p-6 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              {previewResult.summary.errorRows > 0 ? (
                <label className="flex items-start space-x-2.5 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-3 cursor-pointer max-w-xl">
                  <input
                    type="checkbox"
                    checked={skipErrorsConfirmed}
                    onChange={(e) => setSkipErrorsConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#2563EB] cursor-pointer shrink-0"
                  />
                  <span className="font-semibold leading-relaxed">
                    <AlertTriangle className="w-3.5 h-3.5 inline mr-1 text-amber-600" />
                    Skip {previewResult.summary.errorRows} row(s) with errors and sync only the{' '}
                    <strong>{previewResult.summary.validRows} valid record(s)</strong> into the
                    system.
                  </span>
                </label>
              ) : (
                <p className="text-xs text-[#475569]">
                  All <strong>{previewResult.summary.validRows}</strong> valid records will be
                  synced into Bookings, Official Bills &amp; Name Plate Subscriptions (
                  {previewResult.summary.duplicateRows} duplicates auto-skipped).
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={committing}
                onClick={handleReset}
                className="min-h-[44px] px-4 py-2 bg-white hover:bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] rounded-xl font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canCommit}
                onClick={() => void handleCommitSync()}
                className="min-h-[44px] px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs inline-flex items-center space-x-2 cursor-pointer shadow-sm"
              >
                {committing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Syncing Records...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Sync {previewResult.summary.validRows} Valid Records to System</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Sync Confirmation Report */}
      {commitResult && (
        <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 sm:p-6 bg-emerald-50/70 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-emerald-950">
                  Sync Complete — {commitResult.summary.importedCount} Record(s) Processed
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Generated {commitResult.summary.billsGenerated} sequential bills &amp;{' '}
                  {commitResult.summary.subscriptionsCreated} QR-tagged Name Plate subscriptions
                  (Total: ₹{commitResult.summary.totalAmountImported.toLocaleString('en-IN')}).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('subscriptions')}
                className="min-h-[40px] px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 rounded-xl font-bold text-xs inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <span>Open Subscriptions Hub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bills')}
                className="min-h-[40px] px-3.5 py-2 bg-[#1E293B] hover:bg-slate-800 text-white rounded-xl font-bold text-xs inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <span>Open Bills Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-3.5">Excel Row</th>
                  <th className="p-3.5">Bill Number</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Customer &amp; Pet</th>
                  <th className="p-3.5">Name Plate Tag &amp; Expiry</th>
                  <th className="p-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {commitResult.importedRecords.map((rec) => (
                  <tr key={rec.billNumber} className="hover:bg-[#F8FAFC]">
                    <td className="p-3.5 font-mono text-[#64748B]">#{rec.rowNumber}</td>
                    <td className="p-3.5 font-mono font-bold text-[#2563EB]">{rec.billNumber}</td>
                    <td className="p-3.5 font-mono text-[#1E293B]">{rec.bookingDate}</td>
                    <td className="p-3.5">
                      <span className="font-bold text-[#1E293B]">{rec.customerName}</span>{' '}
                      <span className="text-[#64748B]">· {rec.petName}</span>
                    </td>
                    <td className="p-3.5">
                      {rec.tagSerial ? (
                        <span className="font-mono text-emerald-700 font-semibold">
                          {rec.tagSerial} · Exp {rec.expiryDate}
                        </span>
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-[#1E293B]">
                      ₹{rec.totalAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

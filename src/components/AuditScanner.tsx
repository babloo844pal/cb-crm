'use client';

import React, { useState } from 'react';
import { NamePlateSubscription, AuditLog, SubscriptionStatus } from '../lib/types';
import type { AuditVerificationResult } from '../lib/apiClient';
import {
  ScanLine,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Camera,
  Clock,
  ArrowRight,
  Flag,
  Loader2,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';

interface AuditScannerProps {
  subscriptions: NamePlateSubscription[];
  auditLogs: AuditLog[];
  activeLocationId?: string;
  onVerifyTag: (input: {
    tagSerial: string;
    plotSector: string;
    plotNumber: string;
    locationId?: string;
  }) => Promise<AuditVerificationResult>;
  setActiveTab: (tab: string) => void;
}

export const AuditScanner: React.FC<AuditScannerProps> = ({
  subscriptions,
  auditLogs,
  activeLocationId,
  onVerifyTag,
  setActiveTab,
}) => {
  const [tagInput, setTagInput] = useState('');
  const [sectorInput, setSectorInput] = useState('Sector A');
  const [plotInput, setPlotInput] = useState('A1-05');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    tagSerial: string;
    subscription?: NamePlateSubscription;
    statusResult: SubscriptionStatus;
    notes: string;
    auditedAt: string;
  } | null>(null);

  const handlePerformAudit = async (tagToVerify?: string) => {
    const serial = (tagToVerify || tagInput).trim();
    if (!serial || isVerifying) return;

    setErrorMessage(null);
    setIsVerifying(true);
    try {
      const response = await onVerifyTag({
        tagSerial: serial,
        plotSector: sectorInput,
        plotNumber: plotInput,
        locationId: activeLocationId && activeLocationId !== 'ALL' ? activeLocationId : undefined,
      });

      setScanResult({
        ...response.verification,
        auditedAt: new Date(response.auditLog.scannedAt).toLocaleTimeString('en-IN'),
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to verify plate tag against server ledger.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const sampleValidTag = subscriptions.find((s) => s.daysUntilExpiry > 7)?.tagSerial;
  const sampleExpiringTag = subscriptions.find((s) => s.daysUntilExpiry <= 7)?.tagSerial;

  const isPositiveStatus = (status: SubscriptionStatus) =>
    status === 'ACTIVE' || status === 'ALLOTTED_TODAY' || status === 'RENEWED_TODAY';

  const isWarningStatus = (status: SubscriptionStatus) =>
    status === 'EXPIRED' || status === 'EXPIRING_SOON' || status === 'PENDING_RENEWAL';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 bg-[#2563EB] text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <ScanLine className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Supervisor Ground Audit & QR Tag Verification
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Server-verified field audit tool to check physical name plates against cleared subscription records in MySQL.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Live Tag Shortcuts (populated dynamically from real branch subscriptions) */}
      {(sampleValidTag || sampleExpiringTag) && (
        <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[#475569] uppercase tracking-wider text-[11px] mr-1">
            Quick Lookup:
          </span>
          {sampleValidTag && (
            <button
              type="button"
              onClick={() => {
                setTagInput(sampleValidTag);
                void handlePerformAudit(sampleValidTag);
              }}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg font-mono font-bold cursor-pointer transition-colors"
            >
              Active Tag ({sampleValidTag})
            </button>
          )}
          {sampleExpiringTag && (
            <button
              type="button"
              onClick={() => {
                setTagInput(sampleExpiringTag);
                void handlePerformAudit(sampleExpiringTag);
              }}
              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-mono font-bold cursor-pointer transition-colors"
            >
              Expiring Tag ({sampleExpiringTag})
            </button>
          )}
        </div>
      )}

      {/* Manual Scanner Form */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <h3 className="text-xs font-bold text-[#2563EB] uppercase tracking-wider flex items-center space-x-2">
          <Camera className="w-4 h-4 text-[#2563EB]" />
          <span>Serial Tag or QR Code Verification</span>
        </h3>

        {errorMessage && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3 text-xs flex items-center space-x-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="audit-tag-serial"
              className="block text-xs font-semibold text-[#1E293B] mb-1.5"
            >
              Tag Serial Number (NPT-XXXXX)
            </label>
            <input
              id="audit-tag-serial"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="e.g. NPT-88901"
              className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-sm text-[#1E293B] font-mono focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white transition-all"
            />
          </div>

          <div>
            <label
              htmlFor="audit-sector"
              className="block text-xs font-semibold text-[#1E293B] mb-1.5"
            >
              Plot Sector
            </label>
            <select
              id="audit-sector"
              value={sectorInput}
              onChange={(e) => setSectorInput(e.target.value)}
              className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-sm text-[#1E293B] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white transition-all cursor-pointer"
            >
              <option value="Sector A">Sector A</option>
              <option value="Sector B">Sector B</option>
              <option value="Sector C">Sector C</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-plot"
              className="block text-xs font-semibold text-[#1E293B] mb-1.5"
            >
              Ground Plot Number
            </label>
            <input
              id="audit-plot"
              type="text"
              value={plotInput}
              onChange={(e) => setPlotInput(e.target.value)}
              className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-sm text-[#1E293B] font-mono focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white transition-all"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isVerifying || !tagInput.trim()}
          onClick={() => void handlePerformAudit()}
          className="w-full min-h-[46px] py-3 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold text-sm transition-all duration-200 shadow-xs flex items-center justify-center space-x-2 cursor-pointer"
        >
          {isVerifying ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Verifying Against Ledger...</span>
            </>
          ) : (
            <>
              <ScanLine className="w-5 h-5" />
              <span>Verify Plate Authentication in Ledger</span>
            </>
          )}
        </button>
      </div>

      {/* Live Scan Verification Result Display Card */}
      {scanResult && (
        <div
          className={`border rounded-2xl p-5 sm:p-6 shadow-md space-y-4 transition-all duration-200 ${
            isPositiveStatus(scanResult.statusResult)
              ? 'bg-emerald-50/90 border-emerald-300'
              : isWarningStatus(scanResult.statusResult)
              ? 'bg-amber-50/90 border-amber-300'
              : 'bg-rose-50/90 border-rose-300'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-black/10 pb-4 gap-3">
            <div className="flex items-center space-x-3.5">
              {isPositiveStatus(scanResult.statusResult) ? (
                <div className="p-2.5 bg-emerald-600 text-white rounded-xl shrink-0">
                  <ShieldCheck className="w-7 h-7" />
                </div>
              ) : isWarningStatus(scanResult.statusResult) ? (
                <div className="p-2.5 bg-amber-600 text-white rounded-xl shrink-0">
                  <AlertTriangle className="w-7 h-7" />
                </div>
              ) : (
                <div className="p-2.5 bg-rose-600 text-white rounded-xl shrink-0">
                  <ShieldAlert className="w-7 h-7" />
                </div>
              )}

              <div>
                <span className="text-xs text-[#475569] font-mono font-semibold">
                  SCAN RESULT FOR TAG #{scanResult.tagSerial}
                </span>
                <h3
                  className={`text-lg sm:text-xl font-extrabold ${
                    isPositiveStatus(scanResult.statusResult)
                      ? 'text-emerald-900'
                      : isWarningStatus(scanResult.statusResult)
                      ? 'text-amber-900'
                      : 'text-rose-900'
                  }`}
                >
                  {isPositiveStatus(scanResult.statusResult)
                    ? 'VERIFIED LEGITIMATE & PAID'
                    : isWarningStatus(scanResult.statusResult)
                    ? 'SUBSCRIPTION RENEWAL REQUIRED'
                    : 'FRAUD ALERT: UNAUTHORIZED / UNPAID PLATE'}
                </h3>
              </div>
            </div>

            <span className="text-xs font-mono bg-white/90 border border-[#CBD5E1] px-3 py-1.5 rounded-full text-[#475569] inline-flex items-center space-x-1.5 self-start sm:self-center">
              <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Audited: {scanResult.auditedAt}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-2 shadow-2xs">
              <div className="font-bold text-[#475569] uppercase tracking-wider border-b border-[#E2E8F0] pb-1.5">
                Database Ledger Record
              </div>
              {scanResult.subscription ? (
                <>
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#64748B]">Pet Name:</span>
                    <span className="font-bold text-[#1E293B]">
                      {scanResult.subscription.petName}
                    </span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#64748B]">Customer Name:</span>
                    <span className="font-bold text-[#1E293B]">
                      {scanResult.subscription.customerName}
                    </span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#64748B]">Registered Plot:</span>
                    <span className="font-mono font-bold text-[#2563EB]">
                      {scanResult.subscription.plotSector} • {scanResult.subscription.plotNumber}
                    </span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#64748B]">Valid Until:</span>
                    <span className="font-mono font-bold text-amber-700">
                      {scanResult.subscription.expiryDate}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-rose-800 space-y-1 py-1">
                  <p className="font-bold text-xs">NO VALID DATABASE RECORD FOUND</p>
                  <p className="text-xs text-[#475569]">
                    Serial tag <strong className="font-mono">{scanResult.tagSerial}</strong> does
                    not exist in the cleared payment ledger for this branch.
                  </p>
                </div>
              )}
            </div>

            <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-2 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="font-bold text-[#475569] uppercase tracking-wider border-b border-[#E2E8F0] pb-1.5">
                  Audit Summary & Persisted Log
                </div>
                <p className="text-[#1E293B] mt-2 leading-relaxed">{scanResult.notes}</p>
              </div>
              {scanResult.subscription ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('subscriptions')}
                  className="text-xs font-bold text-[#2563EB] hover:underline inline-flex items-center space-x-1 pt-2 cursor-pointer self-start"
                >
                  <span>Open in Subscriptions Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="inline-flex items-center space-x-1.5 text-rose-700 font-bold text-[11px] pt-2">
                  <Flag className="w-3.5 h-3.5" />
                  <span>Automatically flagged for removal in audit ledger</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Persisted Field Audit History */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-xs font-bold text-[#1E293B] uppercase tracking-wider flex items-center space-x-2">
            <ClipboardList className="w-4 h-4 text-[#2563EB]" />
            <span>Persisted Field Audit History ({auditLogs.length})</span>
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
              <tr>
                <th className="p-3.5">Tag & Pet</th>
                <th className="p-3.5">Plot</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Audited By</th>
                <th className="p-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-[#64748B]">
                    No field audits recorded yet. Enter a tag serial above to verify and log.
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="p-3.5">
                      <div className="font-mono font-bold text-[#2563EB]">{log.tagSerial}</div>
                      <div className="text-[#475569] text-[11px]">{log.petName}</div>
                    </td>
                    <td className="p-3.5 font-mono font-semibold text-[#1E293B]">
                      {log.plotSector} • {log.plotNumber}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          log.statusResult === 'UNAUTHORIZED'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : isWarningStatus(log.statusResult)
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {log.statusResult === 'UNAUTHORIZED' ? (
                          <ShieldAlert className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        <span>{log.statusResult}</span>
                      </span>
                    </td>
                    <td className="p-3.5 text-[#1E293B] font-medium">{log.scannedBy}</td>
                    <td className="p-3.5 text-[#64748B] font-mono text-[11px]">
                      {new Date(log.scannedAt).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

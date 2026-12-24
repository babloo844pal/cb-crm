'use client';

import React, { useState } from 'react';
import { AppUser, Location, isAdminRole } from '../lib/types';
import { ShieldCheck, X, ChevronDown, LogOut, Loader2 } from 'lucide-react';

interface AuthModalProps {
  currentUser: AppUser;
  locations: Location[];
  onSignOut: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  locations,
  onSignOut,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const userLocation = locations.find((l) => l.id === currentUser.assignedLocationId);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
      setIsOpen(false);
    }
  };

  return (
    <div className="relative">
      {/* Trigger Button in Header */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label="Open account menu"
        className="min-h-[40px] flex items-center space-x-2.5 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1.5 rounded-xl transition-all duration-200 text-xs shadow-2xs cursor-pointer"
      >
        <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center font-bold text-white text-xs shrink-0 overflow-hidden">
          {currentUser.photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentUser.photoURL}
              alt={currentUser.displayName}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            currentUser.displayName.charAt(0).toUpperCase()
          )}
        </div>
        <div className="text-left hidden sm:block">
          <div className="font-bold text-[#1E293B] leading-tight flex items-center space-x-1.5">
            <span className="truncate max-w-[110px]">{currentUser.displayName.split(' ')[0]}</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono font-bold ${
                currentUser.role === 'SUPER_ADMIN'
                  ? 'bg-purple-50 text-purple-800 border border-purple-200'
                  : currentUser.role === 'ADMIN'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : currentUser.role === 'MANAGER'
                  ? 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {currentUser.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : currentUser.role}
            </span>
          </div>
          <span className="text-[11px] text-[#64748B] block leading-tight">
            {currentUser.role === 'SUPER_ADMIN'
              ? 'Super Admin'
              : currentUser.role === 'ADMIN'
              ? 'Global Admin'
              : currentUser.role === 'MANAGER'
              ? `${userLocation?.name?.split(' ')[0] || 'Branch'} Manager`
              : `${userLocation?.name?.split(' ')[0] || 'Branch'} Operator`}
          </span>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
      </button>

      {/* Authenticated Account Popover */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 mt-2 w-80 bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 shadow-xl z-50 text-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <div>
                <span className="font-bold text-[#1E293B] text-sm block">Verified Session</span>
                <span className="text-[10px] text-[#64748B] flex items-center space-x-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  <span>Google Firebase Auth • HttpOnly Cookie</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close account menu"
                className="text-[#64748B] hover:text-[#1E293B] p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0] space-y-1.5">
              <div className="text-[10px] text-[#64748B] uppercase font-bold tracking-wider">
                Currently Signed In
              </div>
              <div className="font-bold text-[#1E293B] text-sm">{currentUser.displayName}</div>
              <div className="text-[#475569] text-xs font-mono break-all">{currentUser.email}</div>
              <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    currentUser.role === 'SUPER_ADMIN'
                      ? 'bg-purple-50 text-purple-800 border border-purple-200'
                      : currentUser.role === 'ADMIN'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : currentUser.role === 'MANAGER'
                      ? 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {currentUser.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : currentUser.role}
                </span>
                <span className="text-[#475569]">
                  {isAdminRole(currentUser.role)
                    ? 'All Locations Access'
                    : currentUser.role === 'MANAGER'
                    ? `${userLocation?.name || 'Assigned Branch'} (Branch Ops)`
                    : `${userLocation?.name || 'Assigned Branch'} (Booking Only)`}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="w-full min-h-[42px] py-2.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-all duration-200 cursor-pointer"
            >
              {signingOut ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing Out...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out Securely</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

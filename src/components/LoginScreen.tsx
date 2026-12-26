'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { ShieldCheck, AlertCircle, Lock, Loader2 } from 'lucide-react';
import { signInWithGoogleForIdToken, isFirebaseClientConfigured } from '../lib/firebase';
import { apiClient, ApiError } from '../lib/apiClient';
import { ThemeToggle } from './ThemeToggle';
import type { AppUser } from '../lib/types';

interface LoginScreenProps {
  onAuthenticated: (user: AppUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firebaseReady = isFirebaseClientConfigured();

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const idToken = await signInWithGoogleForIdToken();
      const res = await apiClient.createSession(idToken);
      onAuthenticated(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        if (err.message.includes('popup-closed-by-user')) {
          setError('Sign-in popup was closed before completing login.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to complete Google sign-in. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col justify-between p-4 sm:p-6">
      <div className="flex justify-end">
        <ThemeToggle showLabel />
      </div>

      <main className="w-full max-w-md mx-auto my-auto">
        <div className="bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center p-2 mx-auto shadow-sm">
              <Image
                src="/icons/logo.png"
                alt="Peaceful Paws CRM Logo"
                width={48}
                height={48}
                unoptimized
                className="w-12 h-12 object-contain"
              />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E293B]">
                Peaceful Paws CRM
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] mt-1">
                Authorized Staff Portal — Multi-Branch Pet Memorial & Plot Allotment System
              </p>
            </div>
          </div>

          {!firebaseReady && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Firebase Configuration Required</p>
                <p className="mt-0.5 text-amber-800">
                  Set <code className="font-mono">NEXT_PUBLIC_FIREBASE_*</code> and server{' '}
                  <code className="font-mono">FIREBASE_*</code> credentials in{' '}
                  <code className="font-mono">.env.local</code> before signing in.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-4 text-xs flex items-start space-x-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading || !firebaseReady}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] py-3 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold text-sm flex items-center justify-center space-x-3 transition-all duration-200 shadow-xs cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying Google Account...</span>
              </>
            ) : (
              <>
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                    alt="Google"
                    className="w-4 h-4"
                  />
                </span>
                <span>Sign In with Authorized Google Account</span>
              </>
            )}
          </button>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 text-[11px] text-[#475569] space-y-2">
            <div className="flex items-center space-x-2 font-bold text-[#1E293B]">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Zero-Trust Access Policy</span>
            </div>
            <p className="leading-relaxed">
              Access is strictly restricted to invited staff emails verified by Firebase and backed
              by server-enforced HttpOnly session cookies and branch-level RBAC.
            </p>
            <div className="flex items-center space-x-1.5 text-[10px] text-[#64748B] pt-1">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Need access? Contact your HQ Administrator to invite your Google email.</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="text-center text-xs text-[#64748B] py-4">
        Peaceful Paws CRM • Protected Staff Application
      </footer>
    </div>
  );
};

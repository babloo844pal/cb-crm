'use client';

import React, { useState } from 'react';
import { AppUser, Location, isAdminRole } from '../lib/types';
import {
  UserCheck,
  UserPlus,
  Shield,
  Crown,
  MapPin,
  Mail,
  CheckCircle2,
  Trash2,
  Edit3,
  X,
  Globe,
} from 'lucide-react';

interface StaffManagerProps {
  users: AppUser[];
  locations: Location[];
  currentUser: AppUser;
  onInviteStaff: (newUser: AppUser) => Promise<void>;
  onUpdateStaff: (
    uid: string,
    input: {
      displayName?: string;
      role: 'ADMIN' | 'MANAGER' | 'OPERATOR';
      assignedLocationId?: string | null;
    }
  ) => Promise<void>;
  onRemoveUser: (uid: string) => void;
}

export const StaffManager: React.FC<StaffManagerProps> = ({
  users,
  locations,
  currentUser,
  onInviteStaff,
  onUpdateStaff,
  onRemoveUser,
}) => {
  // Invite Modal State
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'MANAGER' | 'OPERATOR'>('MANAGER');
  const [locationId, setLocationId] = useState(locations[0]?.id || '');
  const [inviteSent, setInviteSent] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit Staff Modal State
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<'ADMIN' | 'MANAGER' | 'OPERATOR'>('MANAGER');
  const [editLocationId, setEditLocationId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const effectiveLocationId = locationId || locations[0]?.id || '';
  const effectiveEditLocationId = editLocationId || locations[0]?.id || '';

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || submitting) return;

    setInviteError(null);
    setSubmitting(true);

    const newUser: AppUser = {
      uid: 'NEW',
      email: email.trim().toLowerCase(),
      displayName: displayName.trim() || email.split('@')[0],
      role,
      assignedLocationId: role === 'ADMIN' ? undefined : effectiveLocationId,
      status: 'INVITED',
    };

    try {
      await onInviteStaff(newUser);
      setInviteSent(true);
      setTimeout(() => {
        setInviteSent(false);
        setShowInviteModal(false);
        setEmail('');
        setDisplayName('');
        setRole('MANAGER');
      }, 1500);
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : 'Unable to invite staff member.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (user: AppUser) => {
    if (user.role === 'SUPER_ADMIN' || user.uid === currentUser.uid) return;
    setEditingUser(user);
    setEditDisplayName(user.displayName);
    setEditRole(user.role);
    setEditLocationId(user.assignedLocationId || locations[0]?.id || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingEdit) return;

    setEditError(null);
    setSavingEdit(true);

    try {
      await onUpdateStaff(editingUser.uid, {
        displayName: editDisplayName.trim() || editingUser.displayName,
        role: editRole,
        assignedLocationId: editRole === 'ADMIN' ? null : effectiveEditLocationId,
      });
      setEditingUser(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to update staff member.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const formatRoleLabel = (r: AppUser['role']) => {
    if (r === 'SUPER_ADMIN') return 'Super Administrator';
    if (r === 'ADMIN') return 'Administrator';
    if (r === 'MANAGER') return 'Branch Manager';
    return 'Front Desk Operator';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 bg-[#2563EB] text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
              Staff &amp; Branch Role Management
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Manage Super Admin, invite or edit Admins, and update roles &amp; assigned branch locations for staff.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setInviteError(null);
            setShowInviteModal(true);
          }}
          className="min-h-[44px] px-4 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold rounded-xl transition-all duration-200 flex items-center justify-center space-x-2 shadow-xs cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Invite Admin / Staff (Google Email)</span>
        </button>
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 space-y-5 text-[#1E293B] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-bold text-base text-[#1E293B]">
                Invite User via Google Account
              </h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                aria-label="Close modal"
                className="text-[#64748B] hover:text-[#1E293B] p-1.5 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inviteSent ? (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-5 rounded-xl text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <h4 className="font-bold text-sm">Invitation Saved!</h4>
                <p className="text-xs text-emerald-800">
                  Google Account <strong>{email}</strong> has been authorized as{' '}
                  <strong>{formatRoleLabel(role)}</strong>. They can now sign in with Google.
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleInvite(e)} className="space-y-4 text-xs">
                {inviteError && (
                  <div
                    role="alert"
                    className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3 text-xs font-medium"
                  >
                    {inviteError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="staff-email"
                    className="block text-[#1E293B] font-semibold mb-1.5"
                  >
                    Staff Google Email *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="staff-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user.name@gmail.com"
                      className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl pl-10 pr-3.5 py-2 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="staff-name"
                    className="block text-[#1E293B] font-semibold mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Suresh Kumar"
                    className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white"
                  />
                </div>

                {/* Role Permission Selector */}
                <div>
                  <label
                    htmlFor="staff-role"
                    className="block text-[#1E293B] font-semibold mb-1.5"
                  >
                    Role Permission Level *
                  </label>
                  <select
                    id="staff-role"
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as 'ADMIN' | 'MANAGER' | 'OPERATOR')
                    }
                    className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white cursor-pointer"
                  >
                    <option value="ADMIN">
                      ADMIN (Full Global Access — All Branches, Packages, Staff, Dashboard)
                    </option>
                    <option value="MANAGER">
                      {/* [DISABLED FOR NOW: Plot Map & Field Audit] MANAGER (Branch Dashboard, Booking, Plot Map, Subscriptions, Field Audit) */}
                      MANAGER (Branch Dashboard, Booking, Name Plate Subscriptions)
                    </option>
                    <option value="OPERATOR">
                      OPERATOR (New Customer Booking Functionality Only)
                    </option>
                  </select>
                  <span className="text-[11px] text-[#64748B] mt-1.5 block">
                    {role === 'ADMIN'
                      ? 'Admins have full global access to all branches, pricing packages, and staff management (cannot modify Super Admin).'
                      : role === 'MANAGER'
                      ? 'Managers can monitor their assigned branch dashboard, bookings, and name plate subscriptions.'
                      : 'Operators can only register new customer bookings and issue receipts for their assigned branch.'}
                  </span>
                </div>

                {role === 'ADMIN' ? (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3 flex items-center space-x-2">
                    <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-[11px] font-semibold">
                      Global Scope: Administrators automatically have access across all cemetery branches.
                    </span>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="staff-branch"
                      className="block text-[#1E293B] font-semibold mb-1.5"
                    >
                      Assigned Cemetery Branch *
                    </label>
                    <select
                      id="staff-branch"
                      value={effectiveLocationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white cursor-pointer"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} ({loc.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] py-3 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white rounded-xl font-bold text-xs transition-all duration-200 shadow-xs cursor-pointer"
                >
                  {submitting ? 'Authorizing Account...' : 'Send Invitation & Grant Role'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Staff Role & Branch Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 space-y-5 text-[#1E293B] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-bold text-base text-[#1E293B]">
                  Edit User Role &amp; Location
                </h3>
                <p className="text-[11px] text-[#64748B] font-mono mt-0.5">
                  {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close edit modal"
                className="text-[#64748B] hover:text-[#1E293B] p-1.5 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4 text-xs">
              {editError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3 text-xs font-medium"
                >
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-staff-name"
                  className="block text-[#1E293B] font-semibold mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="edit-staff-name"
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-staff-role"
                  className="block text-[#1E293B] font-semibold mb-1.5"
                >
                  Role Permission Level *
                </label>
                <select
                  id="edit-staff-role"
                  value={editRole}
                  onChange={(e) =>
                    setEditRole(e.target.value as 'ADMIN' | 'MANAGER' | 'OPERATOR')
                  }
                  className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white cursor-pointer"
                >
                  <option value="ADMIN">
                    ADMIN (Full Global Access — All Branches, Packages, Staff, Dashboard)
                  </option>
                  <option value="MANAGER">
                    MANAGER (Branch Dashboard, Booking, Name Plate Subscriptions)
                  </option>
                  <option value="OPERATOR">
                    OPERATOR (New Customer Booking Functionality Only)
                  </option>
                </select>
                <span className="text-[11px] text-[#64748B] mt-1.5 block">
                  {editRole === 'ADMIN'
                    ? 'Full global admin permissions across all branches.'
                    : editRole === 'MANAGER'
                    ? 'Branch-scoped access to dashboard, bookings, and subscriptions.'
                    : 'Branch-scoped access restricted to new customer bookings only.'}
                </span>
              </div>

              {editRole === 'ADMIN' ? (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3 flex items-center space-x-2">
                  <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-[11px] font-semibold">
                    Global Scope: Branch restriction is cleared when promoted to Administrator.
                  </span>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="edit-staff-branch"
                    className="block text-[#1E293B] font-semibold mb-1.5"
                  >
                    Assigned Cemetery Branch *
                  </label>
                  <select
                    id="edit-staff-branch"
                    value={effectiveEditLocationId}
                    onChange={(e) => setEditLocationId(e.target.value)}
                    className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 text-[#1E293B] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white cursor-pointer"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="min-h-[44px] px-4 py-2 border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#475569] font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white rounded-xl font-bold text-xs transition-all duration-200 shadow-xs cursor-pointer"
                >
                  {savingEdit ? 'Saving Changes...' : 'Save Role & Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Directory Table */}
      <div className="bg-white/90 backdrop-blur-md border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#475569] font-bold uppercase tracking-wider border-b border-[#E2E8F0]">
              <tr>
                <th className="p-4">Staff Member &amp; Email</th>
                <th className="p-4">Role Permission</th>
                <th className="p-4">Assigned Branch</th>
                <th className="p-4">Account Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {users.map((user) => {
                const assignedLoc = locations.find((l) => l.id === user.assignedLocationId);
                const canModify =
                  user.role !== 'SUPER_ADMIN' && user.uid !== currentUser.uid;

                return (
                  <tr key={user.uid} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="p-4 flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-blue-200 text-[#2563EB] font-bold flex items-center justify-center text-xs shrink-0">
                        {user.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-[#1E293B] text-sm">{user.displayName}</div>
                        <div className="text-[#64748B] text-xs font-mono">{user.email}</div>
                      </div>
                    </td>

                    <td className="p-4">
                      <span
                        className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          user.role === 'SUPER_ADMIN'
                            ? 'bg-purple-50 text-purple-800 border border-purple-200'
                            : user.role === 'ADMIN'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : user.role === 'MANAGER'
                            ? 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {user.role === 'SUPER_ADMIN' ? (
                          <Crown className="w-3.5 h-3.5 text-purple-600" />
                        ) : (
                          <Shield className="w-3.5 h-3.5" />
                        )}
                        <span>{formatRoleLabel(user.role)}</span>
                      </span>
                    </td>

                    <td className="p-4">
                      {isAdminRole(user.role) ? (
                        <span className="text-emerald-700 font-bold">Global (All Branches)</span>
                      ) : (
                        <div className="font-semibold text-[#1E293B] flex items-center space-x-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>{assignedLoc ? assignedLoc.name : 'Unassigned'}</span>
                        </div>
                      )}
                    </td>

                    <td className="p-4">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-md text-[10px] font-mono font-bold ${
                          user.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {user.status}
                      </span>
                    </td>

                    <td className="p-4 text-right">
                      {canModify ? (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(user)}
                            className="min-h-[36px] px-2.5 py-1.5 bg-[#EFF6FF] hover:bg-blue-100 border border-blue-200 text-[#2563EB] rounded-xl text-xs font-bold transition-colors inline-flex items-center space-x-1 cursor-pointer"
                            title="Edit Role & Branch"
                            aria-label={`Edit role and location for ${user.displayName}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRemoveUser(user.uid)}
                            className="min-h-[36px] min-w-[36px] p-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs transition-colors inline-flex items-center justify-center cursor-pointer"
                            title="Revoke Access"
                            aria-label={`Revoke access for ${user.displayName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] font-mono font-bold text-[#64748B]">
                          {user.role === 'SUPER_ADMIN' ? 'Protected' : 'You'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

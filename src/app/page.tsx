'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import {
  BillRecord,
  CustomerBooking,
  LeadRecord,
  NamePlateSubscription,
  // [DISABLED FOR NOW: Field Audit]
  // AuditLog,
  Location,
  AppUser,
  SeoNumberRecord,
  ServiceItem,
  ComboPackage,
  RenewSubscriptionInput,
  RevenueStats,
  isAdminRole,
} from '../lib/types';
import {
  apiClient,
  ApiError,
  // [DISABLED FOR NOW: Field Audit]
  // type AuditVerificationResult,
  type CreateBookingInput,
} from '../lib/apiClient';
import { logoutFirebase } from '../lib/firebase';

import { LoginScreen } from '../components/LoginScreen';
import { Sidebar } from '../components/Sidebar';
import { Header } from '../components/Header';
import { Dashboard, SubscriptionFilterPeriod } from '../components/Dashboard';
import { CustomerBookingForm } from '../components/CustomerBooking';
// [DISABLED FOR NOW: Plot Map & Field Audit kept intact for future use]
// import { CinemaPlotView } from '../components/CinemaPlotView';
import { NamePlateSubscriptions } from '../components/NamePlateSubscriptions';
// import { AuditScanner } from '../components/AuditScanner';
import { ServicePackageAdmin } from '../components/ServicePackageAdmin';
import { StaffManager } from '../components/StaffManager';
import { BranchLocationAdmin } from '../components/BranchLocationAdmin';
import { BillingRegister } from '../components/BillingRegister';
import { BillFullScreenModal } from '../components/BillFullScreenModal';
import { ExcelBulkImport } from '../components/ExcelBulkImport';
import { VoiceLeadsHub } from '../components/VoiceLeadsHub';

const EMPTY_STATS: RevenueStats = {
  todayCollection: 0,
  sevenDaysCollection: 0,
  fifteenDaysCollection: 0,
  thirtyDaysCollection: 0,
  totalAllottedToday: 0,
  totalRenewedToday: 0,
  expiringIn1Day: 0,
  expiringIn7Days: 0,
  expiringIn15Days: 0,
  expiringIn30Days: 0,
};

export default function Home() {
  // Auth & Loading State
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Master & Operational Data State (populated strictly from MySQL API)
  const [locations, setLocations] = useState<Location[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [combos, setCombos] = useState<ComboPackage[]>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [activeBillModal, setActiveBillModal] = useState<BillRecord | null>(null);
  const [subscriptions, setSubscriptions] = useState<NamePlateSubscription[]>([]);
  const [seoNumbers, setSeoNumbers] = useState<SeoNumberRecord[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  // [DISABLED FOR NOW: Field Audit]
  // const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<RevenueStats>(EMPTY_STATS);

  // UI Navigation & Filters
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [subscriptionFilter, setSubscriptionFilter] = useState<SubscriptionFilterPeriod>('ALL');
  const [pendingRenewalSub, setPendingRenewalSub] = useState<NamePlateSubscription | null>(null);
  const [pendingLeadToConvert, setPendingLeadToConvert] = useState<LeadRecord | null>(null);

  const showError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      setCurrentUser(null);
      return;
    }
    setApiError(err instanceof Error ? err.message : fallback);
  };

  const fetchBootstrapData = useCallback(async (locFilter: string) => {
    setLoadingData(true);
    try {
      const data = await apiClient.getBootstrap(locFilter);
      setCurrentUser(data.user);
      setLocations(data.locations);
      setServices(data.services);
      setCombos(data.combos);
      setBookings(data.bookings);
      setBills(data.bills || []);
      setSubscriptions(data.subscriptions);
      setSeoNumbers(data.seoNumbers || []);
      setLeads(data.leads || []);
      // [DISABLED FOR NOW: Field Audit]
      // setAuditLogs(data.auditLogs);
      setUsers(data.users);
      setStats(data.stats);
      setApiError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCurrentUser(null);
      } else {
        setApiError(
          err instanceof Error ? err.message : 'Failed to load CRM data from server.'
        );
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  // 1. Check server-verified HttpOnly session on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.getSession();
        if (!active) return;
        if (res.authenticated && res.user) {
          setCurrentUser(res.user);
        } else {
          setCurrentUser(null);
        }
      } catch {
        if (active) setCurrentUser(null);
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // 2. Load MySQL-backed workspace whenever authenticated user or admin branch filter changes
  const currentUid = currentUser?.uid;
  const currentRole = currentUser?.role;
  const currentAssignedLoc = currentUser?.assignedLocationId;

  useEffect(() => {
    if (!currentUid || !currentRole) return;
    const effectiveFilter = isAdminRole(currentRole)
      ? selectedLocationFilter
      : currentAssignedLoc || 'ALL';

    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.getBootstrap(effectiveFilter);
        if (cancelled) return;
        setCurrentUser(data.user);
        setLocations(data.locations);
        setServices(data.services);
        setCombos(data.combos);
        setBookings(data.bookings);
        setBills(data.bills || []);
        setSubscriptions(data.subscriptions);
        setSeoNumbers(data.seoNumbers || []);
        setLeads(data.leads || []);
        // [DISABLED FOR NOW: Field Audit]
        // setAuditLogs(data.auditLogs);
        setUsers(data.users);
        setStats(data.stats);
        setApiError(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setCurrentUser(null);
        } else {
          setApiError(
            err instanceof Error ? err.message : 'Failed to load CRM data from server.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUid, currentRole, currentAssignedLoc, selectedLocationFilter]);

  const handleSignOut = async () => {
    try {
      await apiClient.deleteSession();
      await logoutFirebase();
    } finally {
      setCurrentUser(null);
      setLocations([]);
      setBookings([]);
      setBills([]);
      setActiveBillModal(null);
      setPendingRenewalSub(null);
      setPendingLeadToConvert(null);
      setSubscriptions([]);
      setSeoNumbers([]);
      setLeads([]);
      // [DISABLED FOR NOW: Field Audit]
      // setAuditLogs([]);
      setUsers([]);
      setStats(EMPTY_STATS);
      setSelectedLocationFilter('ALL');
      setActiveTab('dashboard');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex items-center justify-center p-6">
        <div className="flex items-center space-x-3 text-sm font-semibold text-[#475569]">
          <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
          <span>Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  const effectiveTab =
    currentUser.role === 'OPERATOR'
      ? activeTab === 'booking'
        ? 'booking'
        : 'dashboard'
      : activeTab === 'cinema-plots' || activeTab === 'audit'
      ? 'dashboard'
      : currentUser.role === 'MANAGER' &&
        (activeTab === 'packages' || activeTab === 'staff' || activeTab === 'branches')
      ? 'dashboard'
      : activeTab;

  const activeLocationId = isAdminRole(currentUser.role)
    ? selectedLocationFilter
    : currentUser.assignedLocationId || locations[0]?.id || 'ALL';

  // [DISABLED FOR NOW: Plot Map]
  // const activeLocation = locations.find((l) => l.id === activeLocationId);
  const q = searchTerm.toLowerCase().trim();

  const filteredBookings = bookings.filter((b) => {
    const matchesLoc = activeLocationId === 'ALL' || b.locationId === activeLocationId;
    const matchesQuery =
      !q ||
      b.customerName.toLowerCase().includes(q) ||
      b.petName.toLowerCase().includes(q) ||
      b.plotNumber.toLowerCase().includes(q) ||
      b.receiptNo.toLowerCase().includes(q);
    return matchesLoc && matchesQuery;
  });

  const filteredSubscriptions = subscriptions.filter(
    (s) => activeLocationId === 'ALL' || s.locationId === activeLocationId
  );

  const expiringCount = filteredSubscriptions.filter((s) => s.daysUntilExpiry <= 30).length;

  const filteredLeads = leads.filter(
    (l) => activeLocationId === 'ALL' || l.locationId === activeLocationId
  );
  const filteredSeoNumbers = seoNumbers.filter(
    (s) => activeLocationId === 'ALL' || s.locationId === activeLocationId
  );
  const urgentLeadsCount = filteredLeads.filter(
    (l) =>
      l.status === 'ESCALATED' ||
      (l.visitMode === 'AMBULANCE_REQUIRED' && l.status !== 'BOOKED' && l.status !== 'LOST')
  ).length;

  // Live API Mutation Handlers
  const refreshCurrentScope = () => fetchBootstrapData(activeLocationId);

  const handleCreateBooking = async (input: CreateBookingInput) => {
    const created = await apiClient.createBooking(input);
    setPendingLeadToConvert(null);
    await refreshCurrentScope();
    return created;
  };

  const handleRenewSubscription = async (subId: string, input: RenewSubscriptionInput) => {
    try {
      const res = await apiClient.renewSubscription(subId, input);
      setPendingRenewalSub(null);
      await refreshCurrentScope();
      if (res.bill) {
        setActiveBillModal(res.bill);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCurrentUser(null);
      }
      throw err;
    }
  };

  const handleStartRenewalOnBillingScreen = (sub: NamePlateSubscription) => {
    setPendingLeadToConvert(null);
    setPendingRenewalSub(sub);
    setActiveTab('booking');
  };

  const handleConvertLeadToBooking = (lead: LeadRecord) => {
    setPendingRenewalSub(null);
    setPendingLeadToConvert(lead);
    setActiveTab('booking');
  };

  const handleLogBillWhatsapp = async (billId: string) => {
    try {
      const { bill } = await apiClient.logBillWhatsapp(billId);
      setBills((prev) => prev.map((b) => (b.id === bill.id ? bill : b)));
      setActiveBillModal((prev) => (prev && prev.id === bill.id ? bill : prev));
    } catch {
      // Non-blocking audit stamp
    }
  };

  const handleLogReminder = async (subId: string) => {
    try {
      const { subscription } = await apiClient.logSubscriptionReminder(subId);
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === subscription.id ? subscription : s))
      );
    } catch {
      // Non-blocking audit stamp
    }
  };

  // [DISABLED FOR NOW: Field Audit handler kept for future use]
  /*
  const handleVerifyAuditTag = async (input: {
    tagSerial: string;
    plotSector: string;
    plotNumber: string;
    locationId?: string;
  }): Promise<AuditVerificationResult> => {
    const res = await apiClient.verifyAuditTag(input);
    setAuditLogs((prev) => [res.auditLog, ...prev]);
    return res;
  };
  */

  const handleAddLocation = async (newLoc: Location) => {
    try {
      const { location } = await apiClient.createLocation({
        name: newLoc.name,
        code: newLoc.code,
        address: newLoc.address,
        phone: newLoc.phone,
        totalPlots: newLoc.totalPlots,
        supportedServices: newLoc.supportedServices,
      });
      setLocations((prev) => [...prev, location]);
    } catch (err) {
      showError(err, 'Failed to create branch location.');
    }
  };

  const handleUpdateLocation = async (updatedLoc: Location) => {
    try {
      const { location } = await apiClient.updateLocation(updatedLoc.id, {
        name: updatedLoc.name,
        code: updatedLoc.code,
        address: updatedLoc.address,
        phone: updatedLoc.phone,
        totalPlots: updatedLoc.totalPlots,
        occupiedPlots: updatedLoc.occupiedPlots,
        supportedServices: updatedLoc.supportedServices,
      });
      setLocations((prev) => prev.map((l) => (l.id === location.id ? location : l)));
    } catch (err) {
      showError(err, 'Failed to update branch location.');
    }
  };

  const handleAddService = async (newSrv: ServiceItem) => {
    try {
      const { service } = await apiClient.createService({
        name: newSrv.name,
        description: newSrv.description,
        price: newSrv.price,
        category: newSrv.category,
        isSubscription: newSrv.isSubscription,
        effectiveFrom: newSrv.effectiveFrom,
        effectiveTo: newSrv.effectiveTo,
      });
      setServices((prev) => [...prev, service]);
    } catch (err) {
      showError(err, 'Failed to add service.');
    }
  };

  const handleUpdateService = async (updatedSrv: ServiceItem) => {
    try {
      const { service } = await apiClient.updateService(updatedSrv.id, {
        name: updatedSrv.name,
        description: updatedSrv.description,
        price: updatedSrv.price,
        category: updatedSrv.category,
        active: updatedSrv.active !== false,
        effectiveFrom: updatedSrv.effectiveFrom,
        effectiveTo: updatedSrv.effectiveTo,
      });
      setServices((prev) => prev.map((s) => (s.id === service.id ? service : s)));
    } catch (err) {
      showError(err, 'Failed to update service.');
    }
  };

  const handleAddCombo = async (newCombo: ComboPackage) => {
    try {
      const { combo } = await apiClient.createCombo({
        packageName: newCombo.packageName,
        description: newCombo.description,
        bundledServiceIds: newCombo.bundledServiceIds,
        comboPrice: newCombo.comboPrice,
        category: newCombo.category,
        effectiveFrom: newCombo.effectiveFrom,
        effectiveTo: newCombo.effectiveTo,
      });
      setCombos((prev) => [...prev, combo]);
    } catch (err) {
      showError(err, 'Failed to create combo package.');
    }
  };

  const handleUpdateCombo = async (updatedCombo: ComboPackage) => {
    try {
      const { combo } = await apiClient.updateCombo(updatedCombo.id, {
        packageName: updatedCombo.packageName,
        description: updatedCombo.description,
        bundledServiceIds: updatedCombo.bundledServiceIds,
        comboPrice: updatedCombo.comboPrice,
        category: updatedCombo.category,
        active: updatedCombo.active !== false,
        effectiveFrom: updatedCombo.effectiveFrom,
        effectiveTo: updatedCombo.effectiveTo,
      });
      setCombos((prev) => prev.map((c) => (c.id === combo.id ? combo : c)));
    } catch (err) {
      showError(err, 'Failed to update combo package.');
    }
  };

  const handleInviteStaff = async (newUser: AppUser) => {
    const inviteRole: 'ADMIN' | 'MANAGER' | 'OPERATOR' =
      newUser.role === 'ADMIN'
        ? 'ADMIN'
        : newUser.role === 'OPERATOR'
        ? 'OPERATOR'
        : 'MANAGER';
    const { user } = await apiClient.inviteStaff({
      email: newUser.email,
      displayName: newUser.displayName,
      role: inviteRole,
      ...(inviteRole === 'ADMIN'
        ? {}
        : { assignedLocationId: newUser.assignedLocationId || locations[0]?.id || '' }),
    });
    setUsers((prev) => [...prev, user]);
  };

  const handleUpdateStaff = async (
    uid: string,
    input: {
      displayName?: string;
      role: 'ADMIN' | 'MANAGER' | 'OPERATOR';
      assignedLocationId?: string | null;
    }
  ) => {
    const { user } = await apiClient.updateStaff(uid, input);
    setUsers((prev) => prev.map((u) => (u.uid === user.uid ? user : u)));
  };

  const handleRemoveUser = async (uid: string) => {
    try {
      await apiClient.removeStaff(uid);
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
    } catch (err) {
      showError(err, 'Failed to remove staff member.');
    }
  };

  const handleNavigateSubscriptions = (filter: SubscriptionFilterPeriod) => {
    setSubscriptionFilter(filter);
    setActiveTab('subscriptions');
  };

  const handleTabChange = (tab: string) => {
    // [DISABLED FOR NOW: Plot Map & Field Audit tabs]
    if (tab === 'cinema-plots' || tab === 'audit') return;
    if (currentUser.role === 'OPERATOR' && tab !== 'booking' && tab !== 'dashboard') return;
    if (
      currentUser.role === 'MANAGER' &&
      (tab === 'packages' || tab === 'staff' || tab === 'branches')
    ) {
      return;
    }
    if (tab !== 'booking') {
      setPendingRenewalSub(null);
      setPendingLeadToConvert(null);
    }
    if (tab === 'subscriptions' && activeTab !== 'subscriptions') {
      setSubscriptionFilter('ALL');
    }
    setActiveTab(tab);
  };

  return (
    <>
      <div
        className={`min-h-screen bg-[#F8FAFC] text-[#1E293B] flex font-sans antialiased ${
          activeBillModal ? 'no-print' : ''
        }`}
      >
      <Sidebar
        activeTab={effectiveTab}
        setActiveTab={handleTabChange}
        currentUser={currentUser}
        locations={locations}
        selectedLocationFilter={selectedLocationFilter}
        setSelectedLocationFilter={setSelectedLocationFilter}
        expiringCount={expiringCount}
        urgentLeadsCount={urgentLeadsCount}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeTab={effectiveTab}
          setActiveTab={handleTabChange}
          currentUser={currentUser}
          locations={locations}
          selectedLocationFilter={selectedLocationFilter}
          setSelectedLocationFilter={setSelectedLocationFilter}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          expiringCount={expiringCount}
          urgentLeadsCount={urgentLeadsCount}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-3 sm:p-6 md:p-8 max-w-7xl w-full mx-auto space-y-4 sm:space-y-6 overflow-y-auto">
          {apiError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-4 text-xs flex items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center space-x-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => setApiError(null)}
                aria-label="Dismiss error"
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingData && locations.length === 0 ? (
            <div className="bg-white/90 border border-[#E2E8F0] rounded-2xl p-10 flex items-center justify-center space-x-3 text-xs font-semibold text-[#475569]">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
              <span>Loading branch ledger from database...</span>
            </div>
          ) : (
            <>
              {effectiveTab === 'dashboard' && (
                <Dashboard
                  bookings={filteredBookings}
                  bills={bills}
                  subscriptions={filteredSubscriptions}
                  locations={locations}
                  stats={stats}
                  currentUser={currentUser}
                  setActiveTab={handleTabChange}
                  onNavigateSubscriptions={handleNavigateSubscriptions}
                  onViewBill={(bill) => setActiveBillModal(bill)}
                  onLogReminder={handleLogReminder}
                  onStartRenewal={handleStartRenewalOnBillingScreen}
                  onSelectLocationFromDashboard={(locId) => {
                    if (isAdminRole(currentUser.role)) {
                      setSelectedLocationFilter(locId);
                    }
                  }}
                />
              )}

              {effectiveTab === 'leads' && currentUser.role !== 'OPERATOR' && (
                <VoiceLeadsHub
                  currentUser={currentUser}
                  locations={locations}
                  services={services}
                  seoNumbers={filteredSeoNumbers}
                  leads={filteredLeads}
                  onConvertLeadToBooking={handleConvertLeadToBooking}
                  onCreateLead={async (input) => {
                    await apiClient.createLead(input);
                    await refreshCurrentScope();
                  }}
                  onSimulateWebhook={async (input) => {
                    await apiClient.simulateVoiceWebhook(input);
                    await refreshCurrentScope();
                  }}
                  onUpdateLead={async (id, input) => {
                    const { lead } = await apiClient.updateLead(id, input);
                    setLeads((prev) => prev.map((l) => (l.id === lead.id ? lead : l)));
                  }}
                  onCreateSeoNumber={async (input) => {
                    const { seoNumber } = await apiClient.createSeoNumber(input);
                    setSeoNumbers((prev) => [...prev, seoNumber]);
                  }}
                  onUpdateSeoNumber={async (id, input) => {
                    const { seoNumber } = await apiClient.updateSeoNumber(id, input);
                    setSeoNumbers((prev) => prev.map((s) => (s.id === seoNumber.id ? seoNumber : s)));
                  }}
                  onDeleteSeoNumber={async (id) => {
                    await apiClient.deleteSeoNumber(id);
                    setSeoNumbers((prev) => prev.filter((s) => s.id !== id));
                  }}
                />
              )}

              {effectiveTab === 'booking' && locations.length > 0 && (
                <CustomerBookingForm
                  key={
                    pendingRenewalSub
                      ? `renew-${pendingRenewalSub.id}`
                      : pendingLeadToConvert
                      ? `lead-${pendingLeadToConvert.id}`
                      : 'new-booking'
                  }
                  onCreateBooking={handleCreateBooking}
                  onRenewSubscription={handleRenewSubscription}
                  renewalSubscription={pendingRenewalSub}
                  onCancelRenewal={() => setPendingRenewalSub(null)}
                  leadToConvert={pendingLeadToConvert}
                  onCancelLeadConvert={() => setPendingLeadToConvert(null)}
                  onOpenBill={(bill) => setActiveBillModal(bill)}
                  existingBookings={bookings}
                  bills={bills}
                  setActiveTab={handleTabChange}
                  services={services.filter((s) => s.active !== false)}
                  combos={combos.filter((c) => c.active !== false)}
                  locations={locations}
                  currentUser={currentUser}
                />
              )}

              {effectiveTab === 'bills' && currentUser.role !== 'OPERATOR' && (
                <BillingRegister
                  currentUser={currentUser}
                  locations={locations}
                  services={services}
                  activeLocationId={activeLocationId}
                  onViewBill={(bill) => setActiveBillModal(bill)}
                  onBillsChanged={() => void refreshCurrentScope()}
                />
              )}

              {effectiveTab === 'import' && currentUser.role !== 'OPERATOR' && (
                <ExcelBulkImport
                  currentUser={currentUser}
                  locations={locations}
                  onImportComplete={refreshCurrentScope}
                  setActiveTab={handleTabChange}
                />
              )}

              {/* [DISABLED FOR NOW: Plot Map hidden until physical plot structure exists]
              {effectiveTab === 'cinema-plots' && currentUser.role !== 'OPERATOR' && (
                <CinemaPlotView
                  bookings={filteredBookings}
                  subscriptions={filteredSubscriptions}
                  setActiveTab={handleTabChange}
                  locationName={activeLocation?.name || 'All Branches'}
                />
              )}
              */}

              {effectiveTab === 'subscriptions' && currentUser.role !== 'OPERATOR' && (
                <NamePlateSubscriptions
                  key={subscriptionFilter}
                  subscriptions={filteredSubscriptions}
                  services={services}
                  bills={bills}
                  onStartRenewal={handleStartRenewalOnBillingScreen}
                  onLogReminder={handleLogReminder}
                  onViewBill={(bill) => setActiveBillModal(bill)}
                  initialFilterPeriod={subscriptionFilter}
                  globalSearchTerm={searchTerm}
                />
              )}

              {/* [DISABLED FOR NOW: Supervisor Field Audit hidden for future use]
              {effectiveTab === 'audit' && currentUser.role !== 'OPERATOR' && (
                <AuditScanner
                  subscriptions={filteredSubscriptions}
                  auditLogs={auditLogs}
                  activeLocationId={activeLocationId}
                  onVerifyTag={handleVerifyAuditTag}
                  setActiveTab={handleTabChange}
                />
              )}
              */}

              {effectiveTab === 'branches' && isAdminRole(currentUser.role) && (
                <BranchLocationAdmin
                  locations={locations}
                  onAddLocation={handleAddLocation}
                  onUpdateLocation={handleUpdateLocation}
                />
              )}

              {effectiveTab === 'packages' && isAdminRole(currentUser.role) && (
                <ServicePackageAdmin
                  services={services}
                  combos={combos}
                  onAddService={handleAddService}
                  onUpdateService={handleUpdateService}
                  onAddCombo={handleAddCombo}
                  onUpdateCombo={handleUpdateCombo}
                />
              )}

              {effectiveTab === 'staff' && isAdminRole(currentUser.role) && (
                <StaffManager
                  users={users}
                  locations={locations}
                  currentUser={currentUser}
                  onInviteStaff={handleInviteStaff}
                  onUpdateStaff={handleUpdateStaff}
                  onRemoveUser={handleRemoveUser}
                />
              )}
            </>
          )}
        </main>

        <footer className="bg-white/90 backdrop-blur-md border-t border-[#E2E8F0] py-3.5 sm:py-4 text-center text-xs text-[#64748B] font-medium px-4">
          Peaceful Paws CRM • Multi-Branch Pet Memorial &amp; Name Plate Management System
        </footer>
      </div>
    </div>

      {activeBillModal && (
        <BillFullScreenModal
          bill={activeBillModal}
          onClose={() => setActiveBillModal(null)}
          onLogWhatsapp={handleLogBillWhatsapp}
        />
      )}
    </>
  );
}

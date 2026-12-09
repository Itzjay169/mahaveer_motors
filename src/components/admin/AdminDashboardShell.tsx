"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgePercent,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CarFront,
  CreditCard,
  ExternalLink,
  Layers,
  LifeBuoy,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { CarItem, SiteContentData } from "@/lib/types";
import { OverviewData, OverviewTab } from "./OverviewTab";
import { CarsManagerTab } from "./CarsManagerTab";
import { CmsSettingsTab } from "./CmsSettingsTab";
import { OffersCouponsTab } from "./OffersCouponsTab";
import {
  BookingsEnquiriesTab,
  PaymentsTab,
  VendorsTab,
} from "./OperationsTabs";
import {
  FlagsVersionProfileTab,
  NotificationsReportsAuditTab,
  SupportModerationTab,
  UsersRolesSessionsTab,
} from "./GovernanceTabs";

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

const NAV_TABS = [
  { id: "overview", label: "Dashboard & Analytics", icon: BarChart3 },
  { id: "cars", label: "Cars & Featured", icon: CarFront },
  { id: "cms", label: "CMS, Banners & WhatsApp", icon: Layers },
  { id: "offers", label: "Offers, Popups & Coupons", icon: BadgePercent },
  { id: "bookings", label: "Bookings & Enquiries", icon: Calendar },
  { id: "payments", label: "Payments & Refunds", icon: CreditCard },
  { id: "users", label: "Users, Roles & Sessions", icon: Users },
  { id: "vendors", label: "Vendors & Partners", icon: Building2 },
  { id: "support", label: "Tickets & Moderation", icon: LifeBuoy },
  { id: "notifications", label: "Alerts, Reports & Audit", icon: Bell },
  { id: "settings", label: "Flags, Version & Profile", icon: Settings },
];

export function AdminDashboardShell({ user }: { user: AdminUser }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [cars, setCars] = useState<CarItem[]>([]);
  const [cmsData, setCmsData] = useState<{
    settings: SiteContentData["settings"];
    banners: SiteContentData["banners"];
    offers: SiteContentData["offers"];
    categories: SiteContentData["categories"];
    gallery: SiteContentData["gallery"];
  } | null>(null);
  const [coupons, setCoupons] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [usersData, setUsersData] = useState({ users: [], roles: [] });
  const [sessionsData, setSessionsData] = useState({ sessions: [], currentJti: "" });
  const [vendors, setVendors] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [flagsData, setFlagsData] = useState<{ flags: []; versionConfig: null }>({
    flags: [],
    versionConfig: null,
  });

  const refreshAll = useCallback(async () => {
    const [
      ovRes,
      carsRes,
      cmsRes,
      cpRes,
      bkRes,
      enqRes,
      txRes,
      usrRes,
      sesRes,
      vndRes,
      tktRes,
      revRes,
      ntfRes,
      audRes,
      flgRes,
    ] = await Promise.all([
      fetch("/api/admin/overview"),
      fetch("/api/cars?includeAll=true"),
      fetch("/api/admin/content"),
      fetch("/api/admin/coupons"),
      fetch("/api/bookings"),
      fetch("/api/enquiries"),
      fetch("/api/admin/transactions"),
      fetch("/api/admin/users"),
      fetch("/api/admin/sessions"),
      fetch("/api/admin/vendors"),
      fetch("/api/tickets"),
      fetch("/api/reviews?all=true"),
      fetch("/api/admin/notifications"),
      fetch("/api/admin/audit"),
      fetch("/api/admin/flags"),
    ]);

    if (ovRes.ok) setOverview(await ovRes.json());
    if (carsRes.ok) {
      const cd = await carsRes.json();
      setCars(cd.cars || []);
    }
    if (cmsRes.ok) setCmsData(await cmsRes.json());
    if (cpRes.ok) setCoupons((await cpRes.json()).coupons || []);
    if (bkRes.ok) setBookings((await bkRes.json()).bookings || []);
    if (enqRes.ok) setEnquiries((await enqRes.json()).enquiries || []);
    if (txRes.ok) setTransactions((await txRes.json()).transactions || []);
    if (usrRes.ok) setUsersData(await usrRes.json());
    if (sesRes.ok) setSessionsData(await sesRes.json());
    if (vndRes.ok) setVendors((await vndRes.json()).vendors || []);
    if (tktRes.ok) setTickets((await tktRes.json()).tickets || []);
    if (revRes.ok) setReviews((await revRes.json()).reviews || []);
    if (ntfRes.ok) setNotifications((await ntfRes.json()).notifications || []);
    if (audRes.ok) setAuditLogs((await audRes.json()).logs || []);
    if (flgRes.ok) setFlagsData(await flgRes.json());
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const signOut = async () => {
    await fetch("/api/auth/me", { method: "DELETE" });
    window.location.reload();
  };

  const SidebarList = () => (
    <nav className="space-y-1 p-3">
      {NAV_TABS.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setMobileNavOpen(false);
            }}
            className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-bold transition text-left ${
              active
                ? "bg-[#E63918] text-white shadow-sm"
                : "text-slate-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col bg-[#06183D] text-white shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <img
            src="/images/brand/mm-logo.jpg"
            alt="MM Logo"
            className="w-10 h-10 rounded-full object-cover"
          />
          <div>
            <div className="font-display font-extrabold text-sm">
              M/S MAHAVEER MOTORS
            </div>
            <div className="text-[11px] text-[#FACC15]">Admin Control Center</div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarList />
        </div>
        <div className="p-4 border-t border-white/10 space-y-2 text-xs">
          <div className="text-slate-300">
            Signed in: <strong className="text-white">{user.name}</strong>
          </div>
          <div className="text-[11px] text-[#FACC15] uppercase font-bold">
            Role: {user.role}
          </div>
          <div className="flex gap-2 pt-2">
            <Link
              href="/"
              className="flex-1 min-h-[38px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center gap-1 font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Storefront
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="min-h-[38px] px-3 rounded-lg bg-red-600/80 hover:bg-red-600 flex items-center gap-1 font-bold"
            >
              <LogOut className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center text-[#0B2559]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-extrabold text-base sm:text-xl text-[#0B2559]">
              {NAV_TABS.find((t) => t.id === activeTab)?.label || "Dashboard"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-[#0B2559] hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Live Site
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="lg:hidden min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Active Module View */}
        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === "overview" && (
            <OverviewTab data={overview} onNavigateTab={setActiveTab} />
          )}
          {activeTab === "cars" && (
            <CarsManagerTab
              cars={cars}
              categories={cmsData?.categories || []}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "cms" && (
            <CmsSettingsTab cmsData={cmsData} onRefresh={refreshAll} />
          )}
          {activeTab === "offers" && (
            <OffersCouponsTab
              offers={cmsData?.offers || []}
              coupons={coupons}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "bookings" && (
            <BookingsEnquiriesTab
              bookings={bookings}
              enquiries={enquiries}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "payments" && (
            <PaymentsTab transactions={transactions} onRefresh={refreshAll} />
          )}
          {activeTab === "users" && (
            <UsersRolesSessionsTab
              users={usersData.users}
              roles={usersData.roles}
              sessions={sessionsData.sessions}
              currentJti={sessionsData.currentJti}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "vendors" && (
            <VendorsTab vendors={vendors} onRefresh={refreshAll} />
          )}
          {activeTab === "support" && (
            <SupportModerationTab
              tickets={tickets}
              reviews={reviews}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "notifications" && (
            <NotificationsReportsAuditTab
              notifications={notifications}
              auditLogs={auditLogs}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === "settings" && (
            <FlagsVersionProfileTab
              flags={flagsData.flags}
              versionConfig={flagsData.versionConfig}
              userEmail={user.email}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/60 backdrop-blur-xs flex">
          <div className="w-72 max-w-[85vw] bg-[#06183D] text-white h-full flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <span className="font-display font-bold text-sm">Admin Menu</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close admin menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarList />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

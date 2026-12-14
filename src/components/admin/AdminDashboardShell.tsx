"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { CarItem, SiteContentData } from "@/lib/types";
import { notifyLiveChange, useLiveSync } from "@/lib/live-sync";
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
  permissions: string[];
}

// `perms` lists the role permissions that unlock a tab (any one is enough). Tabs without
// `perms` are open to every staff role. The API enforces the same permissions - hiding the
// tab just avoids showing an empty screen full of "403" responses.
const NAV_TABS: Array<{ id: string; label: string; icon: typeof BarChart3; perms?: string[] }> = [
  { id: "overview", label: "Dashboard & Analytics", icon: BarChart3 },
  { id: "cars", label: "Cars & Featured", icon: CarFront, perms: ["cars:read", "cars:write"] },
  {
    id: "cms",
    label: "CMS, Banners & WhatsApp",
    icon: Layers,
    perms: ["banners:manage", "gallery:manage", "categories:manage"],
  },
  {
    id: "offers",
    label: "Offers, Popups & Coupons",
    icon: BadgePercent,
    perms: ["offers:manage", "coupons:manage"],
  },
  {
    id: "bookings",
    label: "Bookings & Enquiries",
    icon: Calendar,
    perms: ["bookings:read", "bookings:manage", "enquiries:manage"],
  },
  {
    id: "payments",
    label: "Payments & Refunds",
    icon: CreditCard,
    perms: ["payments:read", "payments:refund"],
  },
  {
    id: "users",
    label: "Users, Roles & Sessions",
    icon: Users,
    perms: ["users:read", "users:manage"],
  },
  { id: "vendors", label: "Vendors & Partners", icon: Building2, perms: ["vendors:manage"] },
  {
    id: "support",
    label: "Tickets & Moderation",
    icon: LifeBuoy,
    perms: ["tickets:manage", "moderation:manage"],
  },
  { id: "notifications", label: "Alerts, Reports & Audit", icon: Bell },
  { id: "settings", label: "Flags, Version & Profile", icon: Settings },
];

function canAccess(user: AdminUser, perms?: string[]): boolean {
  if (!perms || perms.length === 0) return true;
  if (user.role === "super_admin" || user.permissions.includes("*")) return true;
  return perms.some((perm) => user.permissions.includes(perm));
}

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
    // Each section loads on its own: one failing request (or a section this role may not
    // see) no longer blocks the rest of the dashboard.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- payloads come from our own admin API
    const load = async (url: string, apply: (data: any) => void, perms?: string[]) => {
      if (!canAccess(user, perms)) return;
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) apply(await res.json());
    };
    await Promise.allSettled([
      load("/api/admin/overview", (d) => setOverview(d)),
      load("/api/cars?includeAll=true", (d) => setCars(d.cars || []), ["cars:read", "cars:write"]),
      load("/api/admin/content", (d) => setCmsData(d)),
      load("/api/admin/coupons", (d) => setCoupons(d.coupons || []), ["offers:manage", "coupons:manage"]),
      load("/api/bookings", (d) => setBookings(d.bookings || []), ["bookings:read", "bookings:manage"]),
      load("/api/enquiries", (d) => setEnquiries(d.enquiries || []), ["enquiries:manage"]),
      load("/api/admin/transactions", (d) => setTransactions(d.transactions || []), ["payments:read", "payments:refund"]),
      load("/api/admin/users", (d) => setUsersData(d), ["users:read", "users:manage"]),
      load("/api/admin/sessions", (d) => setSessionsData(d), ["users:manage"]),
      load("/api/admin/vendors", (d) => setVendors(d.vendors || []), ["vendors:manage"]),
      load("/api/tickets", (d) => setTickets(d.tickets || []), ["tickets:manage"]),
      load("/api/reviews?all=true", (d) => setReviews(d.reviews || []), ["moderation:manage"]),
      load("/api/admin/notifications", (d) => setNotifications(d.notifications || [])),
      load("/api/admin/audit", (d) => setAuditLogs(d.logs || []), ["users:manage"]),
      load("/api/admin/flags", (d) => setFlagsData(d)),
    ]);
  }, [user]);

  const handleMutationRefresh = useCallback(async () => {
    await refreshAll();
    notifyLiveChange();
  }, [refreshAll]);

  useEffect(() => {
    // started from a timer (not synchronously) so the first render is never blocked
    const timer = setTimeout(() => {
      void refreshAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshAll]);

  useLiveSync(() => {
    void refreshAll();
  }, 20_000);

  const signOut = async () => {
    await fetch("/api/auth/me", { method: "DELETE" });
    window.location.reload();
  };

  const visibleTabs = NAV_TABS.filter((tab) => canAccess(user, tab.perms));

  // A plain render function (not a <SidebarList /> component): a component created inside
  // another component is a new type on every render, so React rebuilt the whole menu each time.
  const renderSidebar = () => (
    <nav className="space-y-1 p-3">
      {visibleTabs.map((item) => {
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
          {renderSidebar()}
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
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center text-[#0B2559] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-extrabold text-sm sm:text-xl text-[#0B2559] truncate">
              {NAV_TABS.find((t) => t.id === activeTab)?.label || "Dashboard"}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="min-h-[40px] px-2.5 sm:px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-[#0B2559] hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="sm:hidden">Site</span>
              <span className="hidden sm:inline">View Live Site</span>
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="lg:hidden min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-red-600 text-white text-xs font-bold"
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
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "cms" &&
            (cmsData ? (
              <CmsSettingsTab cmsData={cmsData} onRefresh={handleMutationRefresh} />
            ) : (
              // The form copies the saved settings when it first renders, so wait for them -
              // otherwise saving would overwrite the real contact details with placeholders.
              <p className="text-sm text-slate-500">Loading site settings…</p>
            ))}
          {activeTab === "offers" && (
            <OffersCouponsTab
              offers={cmsData?.offers || []}
              coupons={coupons}
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "bookings" && (
            <BookingsEnquiriesTab
              bookings={bookings}
              enquiries={enquiries}
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "payments" && (
            <PaymentsTab transactions={transactions} onRefresh={handleMutationRefresh} />
          )}
          {activeTab === "users" && (
            <UsersRolesSessionsTab
              users={usersData.users}
              roles={usersData.roles}
              sessions={sessionsData.sessions}
              currentJti={sessionsData.currentJti}
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "vendors" && (
            <VendorsTab vendors={vendors} onRefresh={handleMutationRefresh} />
          )}
          {activeTab === "support" && (
            <SupportModerationTab
              tickets={tickets}
              reviews={reviews}
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "notifications" && (
            <NotificationsReportsAuditTab
              notifications={notifications}
              auditLogs={auditLogs}
              onRefresh={handleMutationRefresh}
            />
          )}
          {activeTab === "settings" && (
            <FlagsVersionProfileTab
              // the version form copies its values on first render - re-create it once the saved
              // policy has loaded instead of letting "save" overwrite it with built-in defaults
              key={flagsData.versionConfig ? "loaded" : "pending"}
              flags={flagsData.flags}
              versionConfig={flagsData.versionConfig}
              userEmail={user.email}
              onRefresh={handleMutationRefresh}
            />
          )}
        </main>
      </div>

      {/* Mobile Drawer (Astryx top-layer <dialog> wrapped in dark Theme for crisp contrast) */}
      <Theme theme={neutralTheme} mode="dark">
        <Drawer
          isOpen={mobileNavOpen}
          onOpenChange={setMobileNavOpen}
          side="start"
          width={300}
          label="Admin Navigation Menu"
          className="lg:hidden bg-[#06183D] text-white"
        >
          <Layout
            header={
              <DrawerHeader
                title="Admin Menu"
                subtitle={user.name}
                onOpenChange={setMobileNavOpen}
                className="bg-[#06183D] text-white border-b border-white/10"
              />
            }
            content={
              <LayoutContent padding={0} className="bg-[#06183D]">
                {renderSidebar()}
              </LayoutContent>
            }
            footer={
              <LayoutFooter padding={3} className="bg-[#06183D] border-t border-white/10">
                <div className="flex gap-2 w-full text-xs">
                  <Link
                    href="/"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex-1 min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center gap-1 font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Storefront
                  </Link>
                  <button
                    type="button"
                    onClick={signOut}
                    className="min-h-[40px] px-3 rounded-lg bg-red-600/90 hover:bg-red-600 text-white flex items-center gap-1 font-bold"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Exit
                  </button>
                </div>
              </LayoutFooter>
            }
          />
        </Drawer>
      </Theme>
    </div>
  );
}

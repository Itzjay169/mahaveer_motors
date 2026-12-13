"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CarFront,
  Heart,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { SiteContentData } from "@/lib/types";
import { buildTelUrl, buildWhatsAppUrl, formatPhoneDisplay } from "@/lib/format";

interface SiteHeaderProps {
  content: SiteContentData | null;
  wishlistCount?: number;
}

export function SiteHeader({ content, wishlistCount = 0 }: SiteHeaderProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(wishlistCount);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncWishlist = () => {
      try {
        const raw = localStorage.getItem("mm_wishlist");
        const arr = raw ? (JSON.parse(raw) as number[]) : [];
        setSavedCount(Array.isArray(arr) ? arr.length : 0);
      } catch {
        setSavedCount(0);
      }
    };
    syncWishlist();
    window.addEventListener("mm-wishlist-change", syncWishlist);
    return () => window.removeEventListener("mm-wishlist-change", syncWishlist);
  }, [wishlistCount]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [notifOpen]);

  const company = content?.settings.company_profile;
  const wa = content?.settings.whatsapp_config;
  const waHref = buildWhatsAppUrl(
    wa?.whatsappNumber || "917751899701",
    wa?.defaultGreeting ||
      "Namaste M/S Mahaveer Motors! I would like details about your available pre-owned cars."
  );

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/cars", label: "Buy Cars" },
    { href: "/offers", label: "Special Offers" },
    { href: "/about", label: "About Us" },
    { href: "/contact", label: "Contact Us" },
  ];

  const notifications = content?.notifications || [];
  const maintenanceOn = content?.featureFlags?.maintenance_mode === true;

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        {maintenanceOn && (
          <Banner
            status="warning"
            container="section"
            title="Scheduled Showroom Catalog Sync in Progress"
            description="Live Enquiries & WhatsApp remain active!"
          />
        )}

      {/* Top micro utility bar (desktop) */}
      <div className="hidden md:block bg-[#0B2559] text-white text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-[#FACC15]" />
              {company?.address || "New Cuttack Puri Bypass, Pandara, Bhubaneswar - 751010"}
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-[#FACC15] font-medium">
              Re-Finance & Car Spa Available
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={buildTelUrl(company?.primaryPhone || "7751899701")}
              className="inline-flex items-center gap-1 hover:text-[#FACC15] transition"
            >
              <Phone className="w-3 h-3" />
              {formatPhoneDisplay(company?.primaryPhone || "7751899701")} /{" "}
              {formatPhoneDisplay(company?.secondaryPhone || "8249260969")}
            </a>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-slate-200 hover:text-white font-medium"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#FACC15]" />
              Admin Panel
            </Link>
          </div>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src="/images/brand/mm-logo.jpg"
              alt="M/S Mahaveer Motors Monogram"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-slate-200 shadow-xs shrink-0"
            />
            <div className="leading-tight min-w-0">
              <div className="font-display font-extrabold text-[13px] sm:text-base tracking-tight text-[#0B2559] truncate">
                M/S MAHAVEER MOTORS
              </div>
              <div className="text-[11px] font-medium text-slate-500 hidden xl:block whitespace-nowrap">
                Old Car Sale &amp; Purchase • Pandara, Bhubaneswar
              </div>
            </div>
          </Link>
        </div>

        {/* Desktop Nav Links */}
        <nav className="hidden lg:flex items-center gap-1 shrink-0">
          {navLinks.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition min-h-[40px] inline-flex items-center ${
                  active
                    ? "text-[#E63918] bg-red-50/70"
                    : "text-slate-700 hover:text-[#0B2559] hover:bg-slate-100"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Notification Bell (#4) */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setNotifOpen((p) => !p);
              }}
              aria-expanded={notifOpen}
              aria-label="Announcements and Notifications"
              className="relative min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 transition"
            >
              <Bell className="w-5 h-5" />
              {notifications.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#E63918]" />
              )}
            </button>
            {notifOpen && (
              <div className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[4.25rem] sm:top-auto sm:mt-2 sm:w-80 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0B2559]">
                    Showroom Updates
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-slate-400 hover:text-slate-700 p-1"
                    aria-label="Close notifications"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <EmptyState isCompact title="No new announcements." />
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <div className="text-xs font-bold text-[#0B2559]">
                          {n.title}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          {n.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Saved Wishlist indicator */}
          <Link
            href="/cars?saved=true"
            aria-label="Saved Shortlisted Cars"
            className="hidden sm:inline-flex relative min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 items-center justify-center text-slate-700 transition"
          >
            <Heart className="w-5 h-5" />
            {savedCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E63918] text-white text-[10px] font-bold flex items-center justify-center">
                {savedCount}
              </span>
            )}
          </Link>

          {/* Customer Account Portal */}
          <Link
            href="/account"
            className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-sm font-semibold text-[#0B2559] transition"
          >
            <User className="w-4 h-4" />
            <span className="hidden xl:inline">Account</span>
          </Link>

          {/* WhatsApp Primary CTA */}
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 text-sm font-bold whitespace-nowrap shrink-0 shadow-xs transition"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            WhatsApp Us
          </a>

          {/* Mobile Menu Trigger (>=44px tap target) */}
          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setMobileOpen(true);
            }}
            aria-expanded={mobileOpen}
            aria-label="Open mobile menu"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center text-[#0B2559]"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>

    {/* Mobile Slide-Over Navigation Drawer (Astryx top-layer <dialog> outside <header>) */}
    <Drawer
      isOpen={mobileOpen}
      onOpenChange={setMobileOpen}
      side="end"
      width={320}
      label="Mobile Navigation Menu"
      className="lg:hidden bg-white text-slate-900"
    >
      <Layout
        header={
          <DrawerHeader
            title="M/S Mahaveer Motors"
            subtitle="Pandara, Bhubaneswar"
            hasDivider
            onOpenChange={setMobileOpen}
            startContent={
              <img
                src="/images/brand/mm-logo.jpg"
                alt="MM Logo"
                className="w-9 h-9 rounded-full object-cover shrink-0"
              />
            }
          />
        }
        content={
          <LayoutContent padding={3}>
            <nav className="space-y-1.5" aria-label="Mobile navigation">
              {navLinks.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 min-h-[48px] px-4 rounded-xl text-sm font-semibold transition ${
                      active
                        ? "bg-red-50 text-[#E63918]"
                        : "text-slate-800 hover:bg-slate-100 hover:text-[#0B2559]"
                    }`}
                  >
                    <CarFront className="w-4 h-4 text-[#E63918] shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/cars?saved=true"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between min-h-[48px] px-4 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <span className="flex items-center gap-3">
                  <Heart className="w-4 h-4 text-[#E63918] shrink-0" />
                  Saved Shortlisted Cars
                </span>
                {savedCount > 0 && (
                  <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#E63918] text-white text-xs font-bold flex items-center justify-center">
                    {savedCount}
                  </span>
                )}
              </Link>
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 min-h-[48px] px-4 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <User className="w-4 h-4 text-[#0B2559] shrink-0" />
                My Account &amp; Bookings
              </Link>
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 min-h-[48px] px-4 rounded-xl text-sm font-semibold text-[#0B2559] bg-slate-100"
              >
                <ShieldCheck className="w-4 h-4 text-[#E63918] shrink-0" />
                Dealer Admin Panel
              </Link>
            </nav>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider padding={3} className="bg-slate-50">
            <div className="space-y-2.5 w-full">
              <a
                href={buildTelUrl(company?.primaryPhone || "7751899701")}
                className="w-full min-h-[46px] rounded-xl bg-[#0B2559] text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                Call {formatPhoneDisplay(company?.primaryPhone || "7751899701")}
              </a>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                Chat on WhatsApp
              </a>
            </div>
          </LayoutFooter>
        }
      />
    </Drawer>
    </>
  );
}

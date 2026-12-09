"use client";

import React from "react";
import {
  Activity,
  BadgePercent,
  CarFront,
  CheckCircle2,
  CreditCard,
  Inbox,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { formatINR } from "@/lib/format";

export interface OverviewData {
  kpis: {
    totalCars: number;
    availableCars: number;
    featuredCars: number;
    activeOfferCars: number;
    soldCars: number;
    draftCars: number;
    totalUsers: number;
    activeSessions: number;
    totalBookings: number;
    openBookings: number;
    disputedBookings: number;
    totalTickets: number;
    openTickets: number;
    totalVolume: number;
    totalCommission: number;
    refundedAmount: number;
    moderationPending: number;
  };
  recentCars: Array<{
    id: number;
    brand: string;
    model: string;
    variant: string;
    manufacturing_year: number;
    fixed_price: number;
    discounted_price: number | null;
    status: string;
    is_featured: number;
    views_count: number;
  }>;
  recentEnquiries: Array<{
    id: number;
    customer_name: string;
    phone: string;
    enquiry_type: string;
    status: string;
    message: string;
    created_at: string;
    brand?: string;
    model?: string;
  }>;
  categoryBreakdown: Array<{ label: string; count: number }>;
}

export function OverviewTab({
  data,
  onNavigateTab,
}: {
  data: OverviewData | null;
  onNavigateTab: (tab: string) => void;
}) {
  if (!data) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading live showroom telemetry...
      </div>
    );
  }

  const k = data.kpis;
  const maxCat = Math.max(1, ...data.categoryBreakdown.map((c) => c.count));

  const cards = [
    { label: "Total Cars", value: k.totalCars || 0, icon: CarFront, tone: "bg-blue-50 text-[#0B2559]", tab: "cars" },
    { label: "Available Cars", value: k.availableCars || 0, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700", tab: "cars" },
    { label: "Featured Cars", value: k.featuredCars || 0, icon: Sparkles, tone: "bg-amber-50 text-amber-700", tab: "cars" },
    { label: "Active Offers", value: k.activeOfferCars || 0, icon: BadgePercent, tone: "bg-red-50 text-[#E63918]", tab: "offers" },
    { label: "Total Users", value: k.totalUsers || 0, icon: Users, tone: "bg-indigo-50 text-indigo-700", tab: "users" },
    { label: "Active Sessions", value: k.activeSessions || 0, icon: Activity, tone: "bg-cyan-50 text-cyan-700", tab: "users" },
    { label: "Open Bookings", value: k.openBookings || 0, icon: Inbox, tone: "bg-purple-50 text-purple-700", tab: "bookings" },
    { label: "Moderation Queue", value: k.moderationPending || 0, icon: ShieldAlert, tone: "bg-orange-50 text-orange-700", tab: "support" },
  ];

  return (
    <div className="space-y-6">
      {/* Live KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => onNavigateTab(c.tab)}
            className="text-left rounded-2xl bg-white border border-slate-200 p-4 hover:border-[#0B2559] transition shadow-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500">{c.label}</span>
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${c.tone}`}>
                <c.icon className="w-4 h-4" />
              </span>
            </div>
            <div className="font-display font-extrabold text-2xl text-[#0B2559] tabular-nums">
              {c.value}
            </div>
          </button>
        ))}
      </div>

      {/* Financial Pulse + Inventory Category Bar Chart */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-[#0B2559] text-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#FACC15]">
              Live Payments &amp; Commissions
            </span>
            <CreditCard className="w-5 h-5 text-[#FACC15]" />
          </div>
          <div>
            <div className="text-xs text-slate-300">Completed Transaction Volume</div>
            <div className="font-display font-extrabold text-3xl tabular-nums mt-0.5">
              {formatINR(k.totalVolume)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 text-xs">
            <div>
              <div className="text-slate-300">Dealer Commission</div>
              <div className="font-bold text-base text-emerald-300 tabular-nums">
                {formatINR(k.totalCommission)}
              </div>
            </div>
            <div>
              <div className="text-slate-300">Refunded Total</div>
              <div className="font-bold text-base text-amber-300 tabular-nums">
                {formatINR(k.refundedAmount)}
              </div>
            </div>
          </div>
          <div className="pt-2 flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-white/10 px-2.5 py-1">
              Sold Cars: <strong>{k.soldCars || 0}</strong>
            </span>
            <span className="rounded-lg bg-white/10 px-2.5 py-1">
              Drafts: <strong>{k.draftCars || 0}</strong>
            </span>
            <span className="rounded-lg bg-white/10 px-2.5 py-1">
              Open Tickets: <strong>{k.openTickets || 0}</strong>
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h3 className="font-display font-bold text-base text-[#0B2559]">
            Live Stock Breakdown by Category
          </h3>
          <div className="space-y-3">
            {data.categoryBreakdown.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-700">{item.label}</span>
                  <span className="text-[#0B2559] tabular-nums">{item.count} cars</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#E63918]"
                    style={{ width: `${Math.round((item.count / maxCat) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recently Added Cars & Recent Customer Enquiries */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#0B2559]">
              Recently Added Cars
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("cars")}
              className="text-xs font-bold text-[#E63918] hover:underline"
            >
              Manage All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentCars.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#0B2559]">
                    {c.manufacturing_year} {c.brand} {c.model} {c.variant}
                  </div>
                  <div className="text-slate-500">
                    {c.views_count} views •{" "}
                    <span className="uppercase font-semibold">{c.status}</span>
                  </div>
                </div>
                <div className="font-extrabold text-[#0B2559] tabular-nums">
                  {formatINR(c.discounted_price || c.fixed_price)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#0B2559]">
              Recent Customer Enquiries
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("bookings")}
              className="text-xs font-bold text-[#E63918] hover:underline"
            >
              View Pipeline
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentEnquiries.map((e) => (
              <div key={e.id} className="py-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0B2559]">
                    {e.customer_name} ({e.phone})
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {e.enquiry_type} • {e.status}
                  </span>
                </div>
                <p className="text-slate-600 line-clamp-1">{e.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

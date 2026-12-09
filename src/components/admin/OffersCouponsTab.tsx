"use client";

import React, { useState } from "react";
import { BadgePercent, Plus, Sparkles, Tag, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/format";
import { SiteContentData } from "@/lib/types";

interface CouponRow {
  id: number;
  code: string;
  title: string;
  discount_type: string;
  discount_value: number;
  min_car_price: number;
  max_discount: number;
  usage_limit: number;
  used_count: number;
  valid_from: string;
  valid_until: string;
  is_active: number;
}

export function OffersCouponsTab({
  offers,
  coupons,
  onRefresh,
}: {
  offers: SiteContentData["offers"];
  coupons: CouponRow[];
  onRefresh: () => void;
}) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [discountLabel, setDiscountLabel] = useState("");
  const [showAsPopup, setShowAsPopup] = useState(false);

  const [code, setCode] = useState("");
  const [couponTitle, setCouponTitle] = useState("");
  const [discountType, setDiscountType] = useState<"flat" | "percentage">("flat");
  const [discountValue, setDiscountValue] = useState(15000);
  const [minPrice, setMinPrice] = useState(500000);
  const [validUntil, setValidUntil] = useState("2026-12-31");

  const addOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "offer",
        title,
        subtitle,
        discountLabel,
        showAsPopup,
      }),
    });
    setTitle("");
    setSubtitle("");
    setDiscountLabel("");
    setShowAsPopup(false);
    onRefresh();
  };

  const setPopup = async (id: number, popup: boolean) => {
    await fetch("/api/admin/content", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "offer", id, showAsPopup: popup }),
    });
    onRefresh();
  };

  const deleteOffer = async (id: number) => {
    await fetch("/api/admin/content", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "offer", id }),
    });
    onRefresh();
  };

  const addCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        title: couponTitle,
        discountType,
        discountValue,
        minCarPrice: minPrice,
        validFrom: "2026-01-01",
        validUntil,
      }),
    });
    setCode("");
    setCouponTitle("");
    onRefresh();
  };

  const toggleCoupon = async (id: number, isActive: boolean) => {
    await fetch("/api/admin/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-8">
      {/* Offer & Popup Manager */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <BadgePercent className="w-5 h-5 text-[#E63918]" />
          Manage Offers &amp; Homepage Popup Campaigns
        </h3>

        <form onSubmit={addOffer} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Campaign Title *"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Details / Subtitle"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={discountLabel}
            onChange={(e) => setDiscountLabel(e.target.value)}
            placeholder="Badge (e.g. Save ₹1.2L)"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showAsPopup}
                onChange={(e) => setShowAsPopup(e.target.checked)}
              />
              Show Popup
            </label>
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-[#E63918] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> Create Offer
            </button>
          </div>
        </form>

        <div className="space-y-2.5">
          {offers.map((o) => (
            <div
              key={o.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559] text-sm">{o.title}</div>
                <div className="text-slate-600">{o.subtitle}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPopup(o.id, o.show_as_popup !== 1)}
                  className={`min-h-[36px] px-3 rounded-lg font-bold inline-flex items-center gap-1 ${
                    o.show_as_popup === 1
                      ? "bg-[#FACC15] text-[#0B2559]"
                      : "bg-white border border-slate-300 text-slate-700"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {o.show_as_popup === 1 ? "Active Popup" : "Set as Popup"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteOffer(o.id)}
                  className="p-2 text-red-600"
                  aria-label="Delete offer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* #12 Coupons & Discount Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Tag className="w-5 h-5 text-[#0B2559]" />
          Coupons &amp; Promo Code Governance (#12)
        </h3>
        <form onSubmit={addCoupon} className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-sm">
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="CODE (e.g. FEST50)"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 uppercase"
          />
          <input
            required
            value={couponTitle}
            onChange={(e) => setCouponTitle(e.target.value)}
            placeholder="Promo Title"
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as "flat" | "percentage")}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
          >
            <option value="flat">Flat ₹ Off</option>
            <option value="percentage">% Off</option>
          </select>
          <input
            type="number"
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            placeholder="Value"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[#0B2559] text-white text-xs font-bold"
          >
            Add Coupon
          </button>
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 p-4 bg-slate-50 flex flex-col justify-between gap-2 text-xs"
            >
              <div>
                <div className="flex justify-between items-center">
                  <span className="font-display font-extrabold text-base text-[#0B2559]">
                    {c.code}
                  </span>
                  <span className="font-bold text-[#E63918]">
                    {c.discount_type === "flat"
                      ? formatINR(c.discount_value)
                      : `${c.discount_value}%`}
                  </span>
                </div>
                <p className="text-slate-600 mt-0.5">{c.title}</p>
                <p className="text-slate-400 mt-1">
                  Used {c.used_count}/{c.usage_limit} • Valid till {c.valid_until}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleCoupon(c.id, c.is_active !== 1)}
                className={`min-h-[36px] rounded-lg font-bold ${
                  c.is_active === 1
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {c.is_active === 1 ? "Active — Click to Retire" : "Retired — Click to Activate"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

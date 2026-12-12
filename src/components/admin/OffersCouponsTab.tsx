"use client";

import React, { useState } from "react";
import { BadgePercent, Plus, Sparkles, Tag, Trash2 } from "lucide-react";
import { formatINR, todayIso } from "@/lib/format";
import { SiteContentData } from "@/lib/types";
import { callApi, Notice, NoticeBanner } from "./adminApi";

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
  const [offerValidUntil, setOfferValidUntil] = useState(""); // empty = no expiry
  const [showAsPopup, setShowAsPopup] = useState(false);
  const [offerNotice, setOfferNotice] = useState<Notice>(null);

  const [code, setCode] = useState("");
  const [couponTitle, setCouponTitle] = useState("");
  const [discountType, setDiscountType] = useState<"flat" | "percentage">("flat");
  const [discountValue, setDiscountValue] = useState(15000);
  const [minPrice, setMinPrice] = useState(500000);
  // Rolling default (90 days from today). It used to be a fixed 2026-12-31, so coupons made
  // after that date would have been expired the moment they were created.
  const [validUntil, setValidUntil] = useState(() => todayIso(90));
  const [couponNotice, setCouponNotice] = useState<Notice>(null);

  const addOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/content", "POST", {
      section: "offer",
      title,
      subtitle,
      discountLabel,
      showAsPopup,
      validUntil: offerValidUntil,
    });
    if (!result.ok) {
      setOfferNotice({ ok: false, text: result.error || "Could not create the offer." });
      return;
    }
    setOfferNotice({ ok: true, text: "Offer created." });
    setTitle("");
    setSubtitle("");
    setDiscountLabel("");
    setOfferValidUntil("");
    setShowAsPopup(false);
    onRefresh();
  };

  const setPopup = async (id: number, popup: boolean) => {
    const result = await callApi("/api/admin/content", "PATCH", {
      section: "offer",
      id,
      showAsPopup: popup,
    });
    setOfferNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the offer." });
    onRefresh();
  };

  const deleteOffer = async (id: number) => {
    const result = await callApi("/api/admin/content", "DELETE", { section: "offer", id });
    setOfferNotice(result.ok ? null : { ok: false, text: result.error || "Could not delete the offer." });
    onRefresh();
  };

  const addCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/coupons", "POST", {
      code,
      title: couponTitle,
      discountType,
      discountValue,
      minCarPrice: minPrice,
      validFrom: todayIso(),
      validUntil,
    });
    // keep what the admin typed when the server rejects it, so nothing has to be re-entered
    if (!result.ok) {
      setCouponNotice({ ok: false, text: result.error || "Could not add the coupon." });
      return;
    }
    setCouponNotice({ ok: true, text: `Coupon ${code} added.` });
    setCode("");
    setCouponTitle("");
    onRefresh();
  };

  const toggleCoupon = async (id: number, isActive: boolean) => {
    const result = await callApi("/api/admin/coupons", "PATCH", { id, isActive });
    setCouponNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the coupon." });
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
          <label className="text-xs font-bold text-slate-600 flex flex-col gap-1">
            Valid until (optional)
            <input
              type="date"
              value={offerValidUntil}
              min={todayIso()}
              onChange={(e) => setOfferValidUntil(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm font-normal"
            />
          </label>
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
        <NoticeBanner notice={offerNotice} />

        <div className="space-y-2.5">
          {offers.map((o) => (
            <div
              key={o.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559] text-sm">{o.title}</div>
                <div className="text-slate-600">{o.subtitle}</div>
                <div className="text-slate-400">
                  {o.valid_until ? `Valid until ${o.valid_until}` : "No expiry date"}
                </div>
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
        <form onSubmit={addCoupon} className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-sm">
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
            onChange={(e) => {
              const next = e.target.value as "flat" | "percentage";
              setDiscountType(next);
              // a percentage can never exceed 100 - avoid carrying over the flat ₹ default
              if (next === "percentage" && discountValue > 100) setDiscountValue(10);
              if (next === "flat" && discountValue <= 100) setDiscountValue(15000);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
          >
            <option value="flat">Flat ₹ Off</option>
            <option value="percentage">% Off</option>
          </select>
          <input
            type="number"
            min={1}
            max={discountType === "percentage" ? 100 : undefined}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            placeholder={discountType === "percentage" ? "Percent (1-100)" : "Amount ₹"}
            aria-label="Discount value"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            type="number"
            min={0}
            step={50000}
            value={minPrice}
            onChange={(e) => setMinPrice(Number(e.target.value))}
            placeholder="Min car price ₹"
            aria-label="Minimum car price"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            required
            type="date"
            min={todayIso()}
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            aria-label="Coupon valid until"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[#0B2559] text-white text-xs font-bold"
          >
            Add Coupon
          </button>
        </form>
        <NoticeBanner notice={couponNotice} />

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

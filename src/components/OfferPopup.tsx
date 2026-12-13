"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { Dialog } from "@astryxdesign/core/Dialog";
import { SiteContentData } from "@/lib/types";

export function OfferPopup({ content }: { content: SiteContentData | null }) {
  const [open, setOpen] = useState(false);

  const popupEnabled = content?.featureFlags?.enable_promo_popup !== false;
  const popupOffer = content?.offers?.find(
    (o) => o.is_active === 1 && o.show_as_popup === 1
  );

  useEffect(() => {
    if (!popupEnabled || !popupOffer) return;
    try {
      const seen = sessionStorage.getItem(`mm_offer_seen_${popupOffer.id}`);
      if (!seen) {
        const timer = setTimeout(() => setOpen(true), 3500);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore
    }
  }, [popupEnabled, popupOffer]);

  if (!popupEnabled || !popupOffer) return null;

  const close = () => {
    try {
      sessionStorage.setItem(`mm_offer_seen_${popupOffer.id}`, "1");
    } catch {
      // ignore
    }
    setOpen(false);
  };

  return (
    <Dialog
      isOpen={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
      width={440}
      padding={0}
      purpose="info"
      aria-label={popupOffer.title}
      className="rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
    >
      <div className="relative w-full bg-white text-slate-900">
        <button
          type="button"
          onClick={close}
          aria-label="Close offer popup"
          className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-white/90 text-slate-800 hover:bg-white flex items-center justify-center shadow-md"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-48 bg-[#0B2559]">
          <img
            src={popupOffer.image_url}
            alt={popupOffer.title}
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B2559] via-transparent to-transparent" />
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            {popupOffer.badge_text}
          </span>
        </div>

        <div className="p-6">
          {popupOffer.discount_label && (
            <span className="inline-block rounded-lg bg-red-50 text-[#E63918] border border-red-200 px-2.5 py-1 text-xs font-bold mb-2">
              {popupOffer.discount_label}
            </span>
          )}
          <h3 className="font-display font-bold text-xl text-[#0B2559]">
            {popupOffer.title}
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {popupOffer.subtitle}
          </p>
          <div className="mt-5 flex gap-2.5">
            <Link
              href={popupOffer.cta_link || "/offers"}
              onClick={close}
              className="flex-1 min-h-[44px] rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm flex items-center justify-center transition"
            >
              {popupOffer.cta_text || "Claim Offer"}
            </Link>
            <button
              type="button"
              onClick={close}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

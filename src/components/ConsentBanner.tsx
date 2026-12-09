"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";

/** Compliance Guide #3 & #4: Explicit DPDP Act 2025 & GDPR prior-consent banner */
export function ConsentBanner({ enabled = true }: { enabled?: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    try {
      const saved = localStorage.getItem("mm_privacy_consent");
      if (!saved) {
        setVisible(true);
      }
    } catch {
      // ignore
    }

    const openHandler = () => setVisible(true);
    window.addEventListener("mm-open-consent", openHandler);
    return () => window.removeEventListener("mm-open-consent", openHandler);
  }, [enabled]);

  if (!visible) return null;

  const saveChoice = (analyticsAllowed: boolean) => {
    try {
      localStorage.setItem(
        "mm_privacy_consent",
        JSON.stringify({
          essential: true,
          analytics: analyticsAllowed,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Privacy and Data Consent"
      className="fixed bottom-4 left-4 right-4 md:right-auto md:max-w-lg z-50 rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-[#0B2559] font-display font-bold text-sm">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          Your Privacy & DPDP Consent
        </div>
        <button
          type="button"
          onClick={() => saveChoice(false)}
          aria-label="Dismiss consent banner"
          className="text-slate-400 hover:text-slate-700 p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
        M/S Mahaveer Motors uses essential session cookies for login and enquiries. Optional
        analytics are disabled by default until you consent under the India DPDP Act 2025 &amp;
        GDPR. Read our{" "}
        <Link href="/privacy" className="text-[#E63918] font-semibold underline">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => saveChoice(true)}
          className="min-h-[44px] px-4 rounded-xl bg-[#0B2559] hover:bg-[#06183D] text-white text-xs font-bold transition"
        >
          Accept All
        </button>
        <button
          type="button"
          onClick={() => saveChoice(false)}
          className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
        >
          Essential Only
        </button>
      </div>
    </div>
  );
}

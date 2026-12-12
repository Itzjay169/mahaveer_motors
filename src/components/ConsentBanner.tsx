"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";

const CONSENT_KEY = "mm_privacy_consent";
const CONSENT_CHANGE_EVENT = "mm-consent-change";
const OPEN_CONSENT_EVENT = "mm-open-consent";

function subscribeToConsent(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CONSENT_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CONSENT_CHANGE_EVENT, onChange);
  };
}

// "" = no choice saved yet, "unavailable" = storage blocked / server render (banner stays hidden)
function readConsent(): string {
  try {
    return localStorage.getItem(CONSENT_KEY) ?? "";
  } catch {
    return "unavailable";
  }
}

/** Compliance Guide #3 & #4: Explicit DPDP Act 2025 & GDPR prior-consent banner */
export function ConsentBanner({ enabled = true }: { enabled?: boolean }) {
  const savedChoice = useSyncExternalStore(subscribeToConsent, readConsent, () => "unavailable");
  const [reopened, setReopened] = useState(false);

  // The footer's "Privacy settings" link asks for the banner to be shown again
  useEffect(() => {
    const openHandler = () => setReopened(true);
    window.addEventListener(OPEN_CONSENT_EVENT, openHandler);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, openHandler);
  }, []);

  const visible = enabled && (savedChoice === "" || (reopened && savedChoice !== "unavailable"));
  if (!visible) return null;

  const saveChoice = (analyticsAllowed: boolean) => {
    try {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({
          essential: true,
          analytics: analyticsAllowed,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }
    setReopened(false);
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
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

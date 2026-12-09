import React from "react";
import { getPublicSiteContent } from "@/lib/server-content";
import { StorefrontShell } from "@/components/StorefrontShell";

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const content = getPublicSiteContent();
  const company = content.settings.company_profile;

  return (
    <StorefrontShell content={content}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-10 space-y-6 shadow-xs">
          <h1 className="font-display font-extrabold text-3xl text-[#0B2559]">
            Privacy Policy &amp; DPDP Act 2025 Compliance
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>{company?.companyName || "M/S Mahaveer Motors"}</strong> (Proprietor:{" "}
            {company?.proprietorName || "Jilu Prusty"}, {company?.address}) respects your personal
            data and complies with the Digital Personal Data Protection Act (India DPDP Act 2025),
            GDPR consent-before-tracking rules, and transparent cancellation/refund disclosures.
          </p>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              1. Information We Collect
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              We collect only the contact details you explicitly provide (name, mobile number,
              optional email, and enquiry/booking details) when requesting a vehicle quote,
              test drive, re-finance check, Car Spa booking, or support ticket.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              2. Consent Before Tracking &amp; Cookies
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Essential authentication cookies (`HttpOnly`, `SameSite=Lax`) are used strictly for
              secure login sessions. Non-essential analytics preferences remain disabled until you
              explicitly grant consent via our Consent Banner or Footer Preferences.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              3. Token Reservations, Pricing &amp; Simple Cancellation
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              All vehicle prices, discounted offers, and refundable token reservation terms are
              disclosed clearly upfront prior to confirmation. Customers may request booking
              cancellation or support directly from their{" "}
              <a href="/account" className="text-[#E63918] font-semibold underline">
                Account Portal
              </a>{" "}
              or via showroom support without hidden steps.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              4. Grievance &amp; Data Protection Contact
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Email: <strong>{company?.email || "dkprusty40989@gmail.com"}</strong> • Phone:{" "}
              <strong>+91 {company?.primaryPhone || "7751899701"}</strong>
            </p>
          </section>
        </div>
      </div>
    </StorefrontShell>
  );
}

"use client";

import Link from "next/link";
import {
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { SiteContentData } from "@/lib/types";
import { buildTelUrl, formatPhoneDisplay } from "@/lib/format";

interface SiteFooterProps {
  content: SiteContentData | null;
}

export function SiteFooter({ content }: SiteFooterProps) {
  const company = content?.settings.company_profile;
  const social = content?.settings.social_links;

  const openPrivacyPreferences = () => {
    window.dispatchEvent(new Event("mm-open-consent"));
  };

  return (
    <footer className="bg-[#06183D] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
        <div>
          <div className="flex items-center gap-3 mb-4">
            <img
              src="/images/brand/mm-logo.jpg"
              alt="M/S Mahaveer Motors Logo"
              className="w-11 h-11 rounded-full object-cover border-2 border-white/20"
            />
            <div>
              <h3 className="font-display font-bold text-white text-lg leading-tight">
                {company?.companyName || "M/S Mahaveer Motors"}
              </h3>
              <p className="text-xs text-[#FACC15] font-medium">
                Proprietor: {company?.proprietorName || "Jilu Prusty"}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed mb-4">
            {company?.tagline || "A Complete Unit of Old Car Sale & Purchase"}.
            {" "}Instant Re-Finance facility & dedicated Car Spa, Polish & Service bay in Bhubaneswar.
          </p>
          <div className="flex items-center gap-2.5">
            <a
              href={social?.facebook || "https://facebook.com"}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#E63918] text-white flex items-center justify-center transition"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M13.5 9H16V6h-2.5C11.57 6 10 7.57 10 9.5V11H8v3h2v7h3v-7h2.4l.6-3H13V9.5c0-.28.22-.5.5-.5z" />
              </svg>
            </a>
            <a
              href={social?.instagram || "https://instagram.com"}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#E63918] text-white flex items-center justify-center transition"
            >
              <svg className="w-4 h-4 stroke-current fill-none" viewBox="0 0 24 24" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="2" width="20" height="20" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a
              href={social?.youtube || "https://youtube.com"}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#E63918] text-white flex items-center justify-center transition"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21.8 8s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16.2 4.9 12 4.9 12 4.9h0s-4.2 0-7 .2c-.4.1-1.2.1-2 .9-.6.6-.8 2-.8 2S2 9.6 2 11.2v1.5c0 1.6.2 3.2.2 3.2s.2 1.4.8 2c.8.8 1.8.8 2.2.9 1.6.1 6.8.2 6.8.2s4.2 0 7-.2c.4-.1 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.2v-1.5C22 9.6 21.8 8 21.8 8zM9.8 14.8V9.2l5.2 2.8-5.2 2.8z" />
              </svg>
            </a>
          </div>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-4">
            Marketplace
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link href="/cars" className="hover:text-[#FACC15] transition">
                Buy Certified Used Cars
              </Link>
            </li>
            <li>
              <Link href="/offers" className="hover:text-[#FACC15] transition">
                Special Offers & Discounts
              </Link>
            </li>
            <li>
              <Link href="/about" className="hover:text-[#FACC15] transition">
                About Proprietor & Car Spa
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-[#FACC15] transition">
                Sell Your Car / Re-Finance
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-[#FACC15] transition">
                Customer Portal & Bookings
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-4">
            Showroom Contact
          </h4>
          <ul className="space-y-3 text-sm">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" />
              <span>
                {company?.address ||
                  "New Cuttack Puri Bypass, Pandara, Bhubaneswar - 751010, Odisha"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#FACC15] shrink-0" />
              <span>
                <a
                  href={buildTelUrl(company?.primaryPhone || "7751899701")}
                  className="hover:text-white"
                >
                  {formatPhoneDisplay(company?.primaryPhone || "7751899701")}
                </a>
                {", "}
                <a
                  href={buildTelUrl(company?.secondaryPhone || "8249260969")}
                  className="hover:text-white"
                >
                  {formatPhoneDisplay(company?.secondaryPhone || "8249260969")}
                </a>
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#FACC15] shrink-0" />
              <a
                href={`mailto:${company?.email || "dkprusty40989@gmail.com"}`}
                className="hover:text-white break-all"
              >
                {company?.email || "dkprusty40989@gmail.com"}
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-4">
            Compliance & Governance
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link href="/privacy" className="hover:text-[#FACC15] transition">
                Privacy Policy (DPDP Act 2025 & GDPR)
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={openPrivacyPreferences}
                className="hover:text-[#FACC15] transition text-left"
              >
                Cookie & Tracking Consent Settings
              </button>
            </li>
            <li>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 text-[#FACC15] hover:underline font-medium"
              >
                <ShieldCheck className="w-4 h-4" />
                Dealer Admin Control Center
              </Link>
            </li>
          </ul>
          <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300">
            Showroom Hours: {company?.workingHours || "Mon – Sun: 9:30 AM – 8:30 PM"}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 pb-20 sm:pb-5 px-4 sm:px-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left sm:pr-48">
          <p>
            © {new Date().getFullYear()} {company?.companyName || "M/S Mahaveer Motors"}. All rights reserved.
          </p>
          <p>
            Designed &amp; Developed by{" "}
            <a
              href="https://lumenxo.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FACC15] hover:underline font-semibold"
            >
              Lumenxo Software Private Limited
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

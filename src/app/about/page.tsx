import Link from "next/link";
import { getPublicSiteContent } from "@/lib/server-content";
import { StorefrontShell } from "@/components/StorefrontShell";
import { CheckCircle2, MapPin, Phone, ShieldCheck, Sparkles, Wrench } from "lucide-react";

export const dynamic = "force-dynamic";

export default function AboutPage() {
  const content = getPublicSiteContent();
  const company = content.settings.company_profile;
  const about = content.settings.about_us;

  return (
    <StorefrontShell content={content} showFooter>
      <section className="bg-[#0B2559] text-white py-8 sm:py-12 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold">
              <ShieldCheck className="w-4 h-4" />
              PROPRIETOR: {company?.proprietorName || "JILU PRUSTY"}
            </span>
            <h1 className="font-display font-extrabold text-2xl sm:text-4xl">
              {about?.headline || "About M/S Mahaveer Motors"}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {about?.story}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/cars"
                className="min-h-[44px] px-5 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm inline-flex items-center"
              >
                Explore Verified Inventory
              </Link>
              <Link
                href="/contact"
                className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm inline-flex items-center"
              >
                Visit Showroom
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl bg-white">
              <img
                src="/images/brand/mahaveer-card.jpg"
                alt="M/S Mahaveer Motors Official Card"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-12">
        {/* Core Services */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#0B2559] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              Old Car Sale &amp; Purchase
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Transparent valuation for sellers and 200-point inspected certified vehicles for buyers across Odisha with verified odometer &amp; clean RC records.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              Re-Finance Facility Available
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Fast loan approvals up to 85% of vehicle value with leading banks and NBFCs, flexible 12–60 month EMIs, and doorstep KYC processing.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Wrench className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-lg text-[#0B2559]">
              Car Spa, Polish &amp; Service
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Dedicated detailing unit at Pandara for foam wash, rubbing-polishing, 9H ceramic protection, interior dry-cleaning, and periodic servicing.
            </p>
          </div>
        </div>

        {/* Highlights Checklist */}
        <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8">
          <h2 className="font-display font-bold text-xl text-[#0B2559] mb-4">
            Why Bhubaneswar Families Trust M/S Mahaveer Motors
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {(about?.highlights || []).map((h) => (
              <div key={h} className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                {h}
              </div>
            ))}
          </div>
          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap gap-6 text-sm text-slate-700">
            <span className="inline-flex items-center gap-2 font-semibold">
              <MapPin className="w-4 h-4 text-[#E63918]" />
              {company?.address}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold">
              <Phone className="w-4 h-4 text-[#0B2559]" />
              +91 {company?.primaryPhone} / +91 {company?.secondaryPhone}
            </span>
          </div>
        </div>

        {/* Showroom & Car Spa Gallery */}
        <div>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B2559] mb-4 sm:mb-5">
            Showroom &amp; Car Spa Gallery
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {content.gallery.map((g) => (
              <div
                key={g.id}
                className="rounded-xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs"
              >
                <div className="aspect-[4/3] bg-slate-100">
                  <img
                    src={g.image_url}
                    alt={g.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 sm:p-3.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#E63918]">
                    {g.category.replace("_", " ")}
                  </span>
                  <h3 className="font-display font-bold text-xs sm:text-sm text-[#0B2559] mt-0.5 line-clamp-2">
                    {g.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-1 line-clamp-2">{g.caption}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </StorefrontShell>
  );
}

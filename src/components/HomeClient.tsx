"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgePercent,
  Banknote,
  Bot,
  CarFront,
  CheckCircle2,
  FileCheck2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Carousel } from "@astryxdesign/core/Carousel";
import { useSnapPaging } from "@astryxdesign/core/SnapPaging";
import { CarItem, SiteContentData } from "@/lib/types";
import { notifyLiveChange } from "@/lib/live-sync";
import { buildWhatsAppUrl, formatINR, formatPhoneDisplay } from "@/lib/format";
import { StorefrontShell } from "./StorefrontShell";
import { CarCarousel } from "./CarCarousel";
import { BlurText } from "./react-bits/BlurText";
import { CountUp } from "./react-bits/CountUp";
import { ShinyText } from "./react-bits/ShinyText";
import { TiltedCard } from "./react-bits/TiltedCard";
import { SpotlightCard } from "./react-bits/SpotlightCard";
import { AstryxBadge } from "./AstryxBadge";

interface HomeClientProps {
  content: SiteContentData;
  cars: CarItem[];
}

export function HomeClient({ content, cars }: HomeClientProps) {
  const router = useRouter();
  const advisorSnapPaging = useSnapPaging();
  const [heroTab, setHeroTab] = useState<"buy" | "sell">("buy");

  // Quick Search states
  const [searchText, setSearchText] = useState("");
  const [budget, setBudget] = useState("all");
  const [fuelType, setFuelType] = useState("all");
  const [minYear, setMinYear] = useState("all");

  // Sell / Valuation quick form
  const [sellReg, setSellReg] = useState("");
  const [sellModel, setSellModel] = useState("");
  const [sellPhone, setSellPhone] = useState("");
  const [sellStatus, setSellStatus] = useState<string | null>(null);
  const [sellOk, setSellOk] = useState(true);

  // AI Car Advisor
  const [advisorQuery, setAdvisorQuery] = useState("");
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorResult, setAdvisorResult] = useState<{
    summary: string;
    engine: string;
    recommendations: Array<CarItem & { estimatedEmi: number }>;
  } | null>(null);

  // Contact / Quick Enquiry form
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactType, setContactType] = useState<"buy" | "refinance" | "car_spa">("buy");
  const [contactMsg, setContactMsg] = useState("");
  const [contactSent, setContactSent] = useState<string | null>(null);
  const [contactOk, setContactOk] = useState(true);

  const company = content.settings.company_profile;
  const about = content.settings.about_us;
  const waNumber = content.settings.whatsapp_config?.whatsappNumber || "917751899701";

  const activeBanner = content.banners[0];
  const publishedCars = cars.filter((c) => c.status === "published");
  const featuredCars = publishedCars.filter((c) => c.isFeatured);
  const discountedCars = publishedCars.filter(
    (c) =>
      c.discountedPrice &&
      c.discountedPrice > 0 &&
      c.discountedPrice < c.fixedPrice
  );
  const heroCar = featuredCars[0] || publishedCars[0];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchText.trim()) params.set("q", searchText.trim());
    if (fuelType !== "all") params.set("fuelType", fuelType);
    if (minYear !== "all") params.set("year", minYear);
    if (budget === "under8") params.set("maxPrice", "800000");
    if (budget === "8to15") {
      params.set("minPrice", "800000");
      params.set("maxPrice", "1500000");
    }
    if (budget === "15to25") {
      params.set("minPrice", "1500000");
      params.set("maxPrice", "2500000");
    }
    if (budget === "above25") params.set("minPrice", "2500000");
    router.push(`/cars?${params.toString()}`);
  };

  const handleSellSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSellStatus(null);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: `Car Seller (${sellReg || "Odisha"})`,
          phone: sellPhone,
          message: `Valuation Request — Reg: ${sellReg}, Car: ${sellModel}`,
          enquiryType: "sell_valuation",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notifyLiveChange();
        setSellOk(true);
        setSellStatus("Valuation request received! Jilu Prusty's team will call you shortly.");
        setSellReg("");
        setSellModel("");
        setSellPhone("");
      } else {
        setSellOk(false);
        setSellStatus(data.error || "Please enter a valid 10-digit mobile number.");
      }
    } catch {
      setSellOk(false);
      setSellStatus("Network error. Please check your connection and try again.");
    }
  };

  const handleAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advisorQuery.trim()) return;
    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: advisorQuery }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAdvisorResult(data);
      } else {
        // e.g. the advisor switched off in Feature Flags, or too many requests
        setAdvisorError(data.error || "The advisor is unavailable right now. Please try again.");
      }
    } catch {
      setAdvisorError("Network error. Please check your connection and try again.");
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSent(null);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: contactName,
          phone: contactPhone,
          email: contactEmail,
          enquiryType: contactType,
          message: contactMsg,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notifyLiveChange();
        setContactOk(true);
        setContactSent("Enquiry submitted! Our Pandara showroom desk will reach out right away.");
        setContactName("");
        setContactPhone("");
        setContactEmail("");
        setContactMsg("");
      } else {
        setContactOk(false);
        setContactSent(data.error || "Could not submit enquiry. Please verify fields.");
      }
    } catch {
      setContactOk(false);
      setContactSent("Network error. Please check your connection and try again.");
    }
  };

  return (
    <StorefrontShell content={content} showOfferPopup>
      {/* 1. HERO BANNER WITH FEATURED CAR (Cars24 Split Architecture) */}
      <section className="relative bg-gradient-to-br from-[#06183D] via-[#0B2559] to-[#12367E] text-white overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,#E63918,transparent_45%)]"
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-12 sm:pt-8 sm:pb-16 lg:py-14 relative z-10">
          <div className="grid lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            {/* Left Copy + Dual Intent Widget */}
            <div className="lg:col-span-7 space-y-4 sm:space-y-5">
              <div className="inline-flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold shadow-xs">
                  Bhubaneswar&apos;s #1 Certified Hub
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                  <ShinyText text={activeBanner?.highlight_badge || "M/S MAHAVEER MOTORS ASSURED"} />
                </span>
              </div>

              <h1 className="font-display font-extrabold text-2xl sm:text-4xl lg:text-5xl leading-tight tracking-tight">
                <BlurText
                  text={
                    activeBanner?.title ||
                    "Drive Home Certified Pre-Owned Cars in Bhubaneswar"
                  }
                />
              </h1>

              <p className="text-slate-200 text-sm sm:text-base max-w-2xl leading-relaxed">
                {activeBanner?.subtitle ||
                  "A Complete Unit of Old Car Sale & Purchase, Instant Re-Finance Facility, and Signature Car Spa, Polish & Service at New Cuttack Puri Bypass, Pandara."}
              </p>

              {/* Cars24 Dual-Intent Switcher */}
              <div className="bg-white text-slate-900 rounded-2xl p-3.5 sm:p-5 shadow-2xl border border-slate-200 max-w-2xl">
                <div className="flex gap-2 p-1 rounded-xl bg-slate-100 mb-4">
                  <button
                    type="button"
                    onClick={() => setHeroTab("buy")}
                    className={`flex-1 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition ${
                      heroTab === "buy"
                        ? "bg-[#0B2559] text-white shadow-xs"
                        : "text-slate-700 hover:text-[#0B2559]"
                    }`}
                  >
                    Buy Certified Cars
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroTab("sell")}
                    className={`flex-1 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition ${
                      heroTab === "sell"
                        ? "bg-[#E63918] text-white shadow-xs"
                        : "text-slate-700 hover:text-[#E63918]"
                    }`}
                  >
                    Sell Car / Instant Valuation
                  </button>
                </div>

                {heroTab === "buy" ? (
                  <form onSubmit={handleSearchSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="relative sm:col-span-2">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchText}
                          onChange={(e) => setSearchText(e.target.value)}
                          placeholder="Search brand, model or city (e.g. Fortuner, Creta, Swift)..."
                          className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2559]"
                        />
                      </div>
                      <select
                        aria-label="Filter by Budget"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm bg-white font-medium"
                      >
                        <option value="all">Any Budget</option>
                        <option value="under8">Under ₹8 Lakh</option>
                        <option value="8to15">₹8 Lakh – ₹15 Lakh</option>
                        <option value="15to25">₹15 Lakh – ₹25 Lakh</option>
                        <option value="above25">Above ₹25 Lakh</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Filter by Fuel Type"
                          value={fuelType}
                          onChange={(e) => setFuelType(e.target.value)}
                          className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 text-sm bg-white font-medium"
                        >
                          <option value="all">Fuel: Any</option>
                          <option value="Petrol">Petrol</option>
                          <option value="Diesel">Diesel</option>
                          <option value="Electric">Electric</option>
                          <option value="CNG">CNG</option>
                        </select>
                        <select
                          aria-label="Filter by Year"
                          value={minYear}
                          onChange={(e) => setMinYear(e.target.value)}
                          className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 text-sm bg-white font-medium"
                        >
                          <option value="all">Year: Any</option>
                          <option value="2023">2023+</option>
                          <option value="2022">2022+</option>
                          <option value="2021">2021+</option>
                          <option value="2020">2020+</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[48px] rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-md"
                    >
                      <Search className="w-4 h-4" />
                      Search {cars.filter((c) => c.status === "published").length} Available Cars
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSellSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={sellReg}
                        onChange={(e) => setSellReg(e.target.value.toUpperCase())}
                        placeholder="Reg No (e.g. OD02AB1234)"
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm uppercase"
                      />
                      <input
                        type="text"
                        required
                        value={sellModel}
                        onChange={(e) => setSellModel(e.target.value)}
                        placeholder="Brand & Model (e.g. 2020 Swift)"
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="tel"
                        required
                        value={sellPhone}
                        onChange={(e) => setSellPhone(e.target.value)}
                        placeholder="10-Digit Mobile No."
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[48px] rounded-xl bg-[#0B2559] hover:bg-[#06183D] text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                    >
                      Get Instant Pandara Showroom Price
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {sellStatus && (
                      <p
                        role={sellOk ? "status" : "alert"}
                        className={`text-xs font-semibold rounded-lg px-3 py-2 border ${
                          sellOk
                            ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                            : "text-red-700 bg-red-50 border-red-200"
                        }`}
                      >
                        {sellStatus}
                      </p>
                    )}
                  </form>
                )}
              </div>
            </div>

            {/* Right Hero Featured Car Showcase */}
            <div className="lg:col-span-5">
              {heroCar && (
                <TiltedCard className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-4 sm:p-5 shadow-2xl">
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold">
                      <Sparkles className="w-3.5 h-3.5" />
                      HERO FEATURED CAR
                    </span>
                    <span className="text-xs font-semibold text-slate-200">
                      {heroCar.registrationNumber}
                    </span>
                  </div>
                  <Link href={`/cars/${heroCar.slug}`} className="block overflow-hidden rounded-2xl bg-slate-100 aspect-[16/10]">
                    <img
                      src={heroCar.images[0] || activeBanner?.image_url || "/images/cars/fortuner.jpg"}
                      alt={`${heroCar.manufacturingYear} ${heroCar.brand} ${heroCar.model}`}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                  </Link>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-lg sm:text-xl text-white">
                        {heroCar.manufacturingYear} {heroCar.brand} {heroCar.model}
                      </h2>
                      <p className="text-xs text-slate-300">
                        {heroCar.variant} • {heroCar.kmDriven.toLocaleString("en-IN")} km • {heroCar.fuelType} • {heroCar.transmission}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <div className="font-display font-extrabold text-xl text-[#FACC15] tabular-nums">
                        {formatINR(heroCar.discountedPrice || heroCar.fixedPrice)}
                      </div>
                      {heroCar.discountedPrice && heroCar.discountedPrice < heroCar.fixedPrice && (
                        <div className="text-xs text-slate-300 line-through tabular-nums">
                          {formatINR(heroCar.fixedPrice)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <Link
                      href={`/cars/${heroCar.slug}`}
                      className="min-h-[44px] rounded-xl bg-white text-[#0B2559] hover:bg-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center transition"
                    >
                      Inspect Full Specs
                    </Link>
                    <a
                      href={buildWhatsAppUrl(
                        waNumber,
                        `Hi M/S Mahaveer Motors, I want to enquire about the featured ${heroCar.manufacturingYear} ${heroCar.brand} ${heroCar.model}!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Deal
                    </a>
                  </div>
                </TiltedCard>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. TRUST PILLARS & CATEGORY SHORTCUTS (Cars24 Super-App Strip) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-6 relative z-20">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              icon: ShieldCheck,
              title: "200-Point Inspected",
              sub: "Verified engine, chassis & non-accidental history",
              color: "text-[#0B2559] bg-blue-50",
            },
            {
              icon: Banknote,
              title: "Re-Finance Facility",
              sub: "Up to 85% loan & rapid 24-hr Odisha approval",
              color: "text-emerald-700 bg-emerald-50",
            },
            {
              icon: FileCheck2,
              title: "100% RC Transfer",
              sub: "End-to-end RTO paperwork & valid insurance",
              color: "text-[#E63918] bg-red-50",
            },
            {
              icon: Wrench,
              title: "Car Spa & Polish",
              sub: "Ceramic shine, deep interior clean & service",
              color: "text-amber-700 bg-amber-50",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl sm:rounded-2xl bg-white border border-slate-200 p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row items-start gap-2 sm:gap-3"
            >
              <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                <item.icon className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-xs sm:text-sm text-[#0B2559]">
                  {item.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
                  {item.sub}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Body-type Category Pills */}
        <div className="mt-6 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 shrink-0 mr-1">
            Browse Category:
          </span>
          {content.categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/cars?category=${cat.slug}`}
              className="shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 hover:border-[#0B2559] hover:bg-[#0B2559] hover:text-white px-4 text-xs font-bold text-[#0B2559] transition"
            >
              <CarFront className="w-3.5 h-3.5" />
              {cat.name}
            </Link>
          ))}
        </div>
      </section>

      {/* 3. SMART AI CAR MATCH ASSISTANT */}
      {content.featureFlags?.enable_ai_car_advisor !== false && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 sm:mt-10">
          <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#0B2559] to-[#173D8B] text-white p-4 sm:p-7 shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1.5 max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-0.5 text-[11px] font-extrabold">
                  <Bot className="w-3.5 h-3.5" />
                  SMART CAR ADVISOR
                </span>
                <h2 className="font-display font-bold text-xl sm:text-2xl">
                  Not sure which car fits your budget &amp; family?
                </h2>
                <p className="text-xs sm:text-sm text-slate-200">
                  Type naturally — e.g. &ldquo;Automatic SUV under 16 lakh&rdquo; or &ldquo;Diesel 4x4 Fortuner&rdquo; — and get instant showroom matches.
                </p>
              </div>
              <form onSubmit={handleAdvisor} className="flex-1 flex flex-col sm:flex-row gap-2.5 max-w-xl">
                <input
                  type="text"
                  value={advisorQuery}
                  onChange={(e) => setAdvisorQuery(e.target.value)}
                  placeholder="Try: Automatic SUV under 16 lakh..."
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-white text-slate-900 text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={advisorLoading}
                  className="min-h-[46px] px-5 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm whitespace-nowrap transition disabled:opacity-60"
                >
                  {advisorLoading ? "Matching..." : "Find Best Match"}
                </button>
              </form>
            </div>

            {advisorError && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-700 text-sm font-semibold px-4 py-3">
                {advisorError}
              </p>
            )}

            {advisorResult && (
              <div className="mt-5 rounded-2xl bg-white text-slate-900 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{advisorResult.summary}</p>
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                    {advisorResult.engine}
                  </span>
                </div>
                <Carousel
                  gap={2}
                  padding={0.5}
                  hasButtons
                  hasEdgeFade={false}
                  hasSnap={advisorSnapPaging}
                  label="AI Advisor Recommended Cars"
                >
                  {advisorResult.recommendations.map((rec) => (
                    <Link
                      key={rec.id}
                      href={`/cars/${rec.slug}`}
                      className="w-[70vw] min-w-[220px] max-w-[280px] sm:w-[270px] shrink-0 p-3 rounded-xl border border-slate-200 hover:border-[#0B2559] flex items-center gap-3 transition bg-slate-50"
                    >
                      <img
                        src={rec.images[0]}
                        alt={rec.model}
                        className="w-20 h-14 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#0B2559] truncate">
                          {rec.manufacturingYear} {rec.brand} {rec.model}
                        </div>
                        <div className="text-xs font-extrabold text-[#E63918] tabular-nums">
                          {formatINR(rec.discountedPrice || rec.fixedPrice)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          EMI ~{formatINR(rec.estimatedEmi)}/mo
                        </div>
                      </div>
                    </Link>
                  ))}
                </Carousel>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. FEATURED CARS SECTION (hidden until at least one car is featured) */}
      {featuredCars.length > 0 && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 sm:mt-12">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5 sm:mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#E63918]">
              Handpicked By Proprietor
            </span>
            <h2 className="font-display font-extrabold text-xl sm:text-3xl text-[#0B2559]">
              Featured Showroom Cars
            </h2>
          </div>
          <Link
            href="/cars?featured=true"
            className="min-h-[40px] sm:min-h-[44px] px-3.5 sm:px-4 rounded-xl border border-[#0B2559] text-[#0B2559] hover:bg-[#0B2559] hover:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition"
          >
            View All Featured
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <CarCarousel
          cars={featuredCars}
          whatsappNumber={waNumber}
          label="Featured Showroom Cars"
        />
      </section>
      )}

      {/* 5. SPECIAL OFFERS & DISCOUNTED CARS (hidden when there is nothing to show) */}
      {(content.coupons.length > 0 || discountedCars.length > 0) && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 sm:mt-14">
        <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-amber-50 via-white to-red-50 border border-amber-200/80 p-3.5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E63918] text-white px-3 py-1 text-xs font-bold mb-2">
                <BadgePercent className="w-4 h-4" />
                SPECIAL OFFERS &amp; PRICE DROPS
              </span>
              <h2 className="font-display font-extrabold text-xl sm:text-3xl text-[#0B2559]">
                Discounted Cars &amp; Promotional Deals
              </h2>
            </div>
            <Link
              href="/offers"
              className="min-h-[40px] sm:min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#0B2559] hover:bg-[#06183D] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
            >
              See All Offers &amp; Coupons
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {content.coupons.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 mb-5 sm:mb-6">
              {content.coupons.slice(0, 2).map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-xl sm:rounded-2xl bg-white border border-dashed border-[#E63918] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] sm:text-xs font-bold text-[#E63918]">PROMO CODE</div>
                    <div className="font-display font-extrabold text-sm sm:text-lg text-[#0B2559] truncate">
                      {cp.code}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-600 line-clamp-2">{cp.title}</p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span className="inline-block rounded-lg sm:rounded-xl bg-[#FACC15] text-[#0B2559] px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-extrabold">
                      {cp.discount_type === "flat"
                        ? `Save ${formatINR(cp.discount_value)}`
                        : `${cp.discount_value}% OFF`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {discountedCars.length > 0 && (
            <CarCarousel
              cars={discountedCars}
              whatsappNumber={waNumber}
              label="Discounted Cars"
            />
          )}
        </div>
      </section>
      )}

      {/* 6. LATEST AVAILABLE CARS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 sm:mt-14">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5 sm:mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0B2559]">
              Freshly Inspected Inventory
            </span>
            <h2 className="font-display font-extrabold text-xl sm:text-3xl text-[#0B2559]">
              Latest Available Cars
            </h2>
          </div>
          <Link
            href="/cars"
            className="min-h-[40px] sm:min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition"
          >
            Explore Full Catalog
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <CarCarousel
          cars={publishedCars}
          whatsappNumber={waNumber}
          label="Latest Available Cars"
        />
      </section>

      {/* 7. ABOUT US & OFFICIAL SHOWROOM IDENTITY SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-12 sm:mt-16">
        <SpotlightCard className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200 p-4 sm:p-10 shadow-sm">
          <div className="grid lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="lg:col-span-6 space-y-4">
              <AstryxBadge label={`Proprietor: ${company?.proprietorName || "Jilu Prusty"}`} tone="info" />
              <h2 className="font-display font-extrabold text-xl sm:text-3xl text-[#0B2559]">
                {about?.headline || "Trusted Pre-Owned Car Hub at Pandara, Bhubaneswar"}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {about?.story}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                {(about?.highlights || []).map((hl) => (
                  <div key={hl} className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-[#0B2559]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{hl}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-slate-100">
                <div>
                  <div className="font-display font-extrabold text-xl sm:text-2xl text-[#E63918]">
                    <CountUp to={12} suffix="+" />
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 font-medium">Years Trust</div>
                </div>
                <div>
                  <div className="font-display font-extrabold text-xl sm:text-2xl text-[#0B2559]">
                    <CountUp to={1850} suffix="+" />
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 font-medium">Cars Sold</div>
                </div>
                <div>
                  <div className="font-display font-extrabold text-xl sm:text-2xl text-emerald-600">
                    <CountUp to={200} suffix="-Pt" />
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 font-medium">Inspection</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md">
                <img
                  src="/images/brand/mahaveer-card.jpg"
                  alt="M/S Mahaveer Motors Official Showroom Card - Jilu Prusty Proprietor"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/about"
                  className="min-h-[44px] px-5 rounded-xl bg-[#0B2559] text-white font-bold text-sm inline-flex items-center gap-2 hover:bg-[#06183D] transition"
                >
                  More About Us &amp; Car Spa Gallery
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </section>

      {/* 8. CONTACT US SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 my-12 sm:my-16">
        <div className="grid lg:grid-cols-12 gap-6 rounded-2xl sm:rounded-3xl bg-[#0B2559] text-white p-4 sm:p-10 shadow-xl">
          <div className="lg:col-span-5 space-y-4 sm:space-y-5">
            <span className="inline-block rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold">
              VISIT PANDARA SHOWROOM
            </span>
            <h2 className="font-display font-extrabold text-xl sm:text-3xl">
              Book a Test Drive, Re-Finance or Car Spa
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Speak directly with Proprietor <strong>{company?.proprietorName || "Jilu Prusty"}</strong> and our showroom specialists in Bhubaneswar.
            </p>
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5" />
                <span>{company?.address}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-[#FACC15] shrink-0" />
                <span>
                  {formatPhoneDisplay(company?.primaryPhone)}
                  {company?.secondaryPhone ? ` / ${formatPhoneDisplay(company.secondaryPhone)}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-[#FACC15] shrink-0" />
                <span className="break-all">{company?.email}</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 bg-white text-slate-900 rounded-2xl p-4 sm:p-6 space-y-3.5"
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Your Full Name *"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Mobile / WhatsApp Number *"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Email (Optional)"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <select
                aria-label="Service Interest"
                value={contactType}
                onChange={(e) =>
                  setContactType(e.target.value as "buy" | "refinance" | "car_spa")
                }
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="buy">Buy / Test Drive a Car</option>
                <option value="refinance">Car Re-Finance / Loan</option>
                <option value="car_spa">Car Spa, Polish & Service</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={contactMsg}
              onChange={(e) => setContactMsg(e.target.value)}
              placeholder="Tell us which car model, budget or Car Spa service you are looking for..."
              className="w-full p-3.5 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 items-stretch sm:items-center">
              <button
                type="submit"
                className="min-h-[46px] px-6 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
              >
                <Send className="w-4 h-4" />
                Submit Enquiry
              </button>
              <a
                href={buildWhatsAppUrl(
                  waNumber,
                  `Namaste Jilu ji! Name: ${contactName || "Customer"}, Enquiry: ${contactType}. ${contactMsg}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4" />
                Direct WhatsApp
              </a>
            </div>
            {contactSent && (
              <p
                role={contactOk ? "status" : "alert"}
                className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                  contactOk
                    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                    : "text-red-700 bg-red-50 border-red-200"
                }`}
              >
                {contactSent}
              </p>
            )}
          </form>
        </div>
      </section>
    </StorefrontShell>
  );
}

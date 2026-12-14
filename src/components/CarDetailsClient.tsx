"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle2,
  Cog,
  FileCheck2,
  Gauge,
  MessageCircle,
  Palette,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { CarItem, SiteContentData } from "@/lib/types";
import { notifyLiveChange } from "@/lib/live-sync";
import {
  buildTelUrl,
  buildWhatsAppUrl,
  calculateMonthlyEmi,
  formatINR,
  formatPhoneDisplay,
  todayIso,
} from "@/lib/format";
import { StorefrontShell } from "./StorefrontShell";

interface ReviewItem {
  id: number;
  author_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface CarDetailsClientProps {
  content: SiteContentData;
  car: CarItem;
  reviews: ReviewItem[];
}

export function CarDetailsClient({
  content,
  car,
  reviews: initialReviews,
}: CarDetailsClientProps) {
  const [activeImage, setActiveImage] = useState(0);

  // EMI Calculator states
  const hasDiscount =
    Boolean(car.discountedPrice) &&
    Number(car.discountedPrice) > 0 &&
    Number(car.discountedPrice) < car.fixedPrice;
  const activePrice = hasDiscount ? Number(car.discountedPrice) : car.fixedPrice;

  const [downPct, setDownPct] = useState(20);
  const [tenureMonths, setTenureMonths] = useState(60);
  const monthlyEmi = calculateMonthlyEmi(activePrice, downPct, 9.75, tenureMonths);

  // Booking / Test Drive state
  const [bookName, setBookName] = useState("");
  const [bookPhone, setBookPhone] = useState("");
  const [bookEmail, setBookEmail] = useState("");
  const [bookType, setBookType] = useState<"test_drive" | "token_reservation">("test_drive");
  // Tomorrow, in India time. (A fixed default date of 2026-12-15 was baked in here, which is
  // already in the past from 16 December onward.)
  const [bookDate, setBookDate] = useState(() => todayIso(1));
  const [bookMsg, setBookMsg] = useState<string | null>(null);
  const [bookOk, setBookOk] = useState(true);

  // Review state
  const [revName, setRevName] = useState("");
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState("");
  const [revStatus, setRevStatus] = useState<string | null>(null);
  const [revOk, setRevOk] = useState(true);

  const waNumber = content.settings.whatsapp_config?.whatsappNumber || "917751899701";
  const primaryPhone = content.settings.company_profile?.primaryPhone || "7751899701";
  const emiEnabled = content.featureFlags?.enable_emi_calculator !== false;
  const bookingEnabled = content.featureFlags?.enable_online_booking !== false;

  const waUrl = buildWhatsAppUrl(
    waNumber,
    `Namaste M/S Mahaveer Motors! I want to book/enquire about the ${car.manufacturingYear} ${car.brand} ${car.model} ${car.variant} (${car.registrationNumber}) listed at ${formatINR(activePrice)}.`
  );

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookMsg(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carId: car.id,
          customerName: bookName,
          customerPhone: bookPhone,
          customerEmail: bookEmail,
          bookingType: bookType,
          scheduledDate: bookDate,
          tokenAmount: bookType === "token_reservation" ? 11000 : 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notifyLiveChange();
        setBookOk(true);
        setBookMsg(
          `Request received! Reference ${data.bookingCode}. Our Pandara showroom team will contact you to confirm your ${bookType === "token_reservation" ? "₹11,000 refundable token reservation" : "test drive"} slot.`
        );
        setBookName("");
        setBookPhone("");
        setBookEmail("");
      } else {
        setBookOk(false);
        setBookMsg(data.error || "Unable to complete booking.");
      }
    } catch {
      setBookOk(false);
      setBookMsg("Network error. Please check your connection and try again.");
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevStatus(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carId: car.id,
          authorName: revName,
          rating: revRating,
          comment: revComment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRevOk(true);
        setRevStatus(data.message);
        setRevName("");
        setRevComment("");
      } else {
        setRevOk(false);
        setRevStatus(data.error || "Could not submit review.");
      }
    } catch {
      setRevOk(false);
      setRevStatus("Network error. Please check your connection and try again.");
    }
  };

  const specSections = [
    {
      title: "Basic Details",
      icon: Car,
      rows: [
        ["Brand", car.brand],
        ["Model", car.model],
        ["Variant", car.variant || "Standard"],
        ["Manufacturing Year", String(car.manufacturingYear)],
      ],
    },
    {
      title: "Engine",
      icon: Cog,
      rows: [
        [
          "Engine CC",
          car.engineCc
            ? `${car.engineCc} cc`
            : car.fuelType === "Electric"
              ? "Electric Motor"
              : "Not specified",
        ],
        [
          "Cylinders",
          car.cylinders
            ? `${car.cylinders} Cylinders`
            : car.fuelType === "Electric"
              ? "N/A (EV)"
              : "Not specified",
        ],
        ["Max Power", car.power || "Verified Stock"],
        ["Peak Torque", car.torque || "Verified Stock"],
      ],
    },
    {
      title: "Performance",
      icon: Gauge,
      rows: [
        ["Fuel Type", car.fuelType],
        ["ARAI / Real Mileage", car.mileage || "Showroom Verified"],
        ["Transmission", car.transmission],
      ],
    },
    {
      title: "Usage",
      icon: Calendar,
      rows: [
        ["Kilometers Driven", `${car.kmDriven.toLocaleString("en-IN")} km`],
        ["Ownership", car.ownership],
      ],
    },
    {
      title: "Exterior & Interior",
      icon: Palette,
      rows: [
        ["Exterior Color", car.exteriorColor],
        ["Body Type", car.bodyType],
        ["Doors", `${car.doors} Doors`],
        ["Seating Capacity", `${car.seatingCapacity} Seater`],
        ["Interior Color", car.interiorColor],
      ],
    },
    {
      title: "Documents & Condition",
      icon: FileCheck2,
      rows: [
        ["Registration", car.registrationNumber || "Odisha RTO"],
        ["Insurance", car.insuranceStatus],
        ["RC Status", car.rcStatus],
        ["Vehicle Condition", car.carCondition],
        ["Service History", car.serviceHistory],
      ],
    },
  ];

  return (
    <StorefrontShell content={content}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <Link
          href="/cars"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#0B2559] hover:text-[#E63918] mb-5 min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Car Inventory
        </Link>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Gallery + Specs + Features + Description */}
          <div className="lg:col-span-7 space-y-6">
            {/* Image Showcase */}
            <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="relative aspect-[16/10] bg-slate-100">
                <img
                  src={car.images[activeImage] || car.images[0]}
                  alt={`${car.manufacturingYear} ${car.brand} ${car.model}`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold">
                    {car.categoryName}
                  </span>
                  {car.isFeatured && (
                    <span className="rounded-full bg-[#0B2559] text-white px-3 py-1 text-xs font-bold inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                      Featured
                    </span>
                  )}
                  {car.status === "sold" && (
                    <span className="rounded-full bg-red-600 text-white px-3 py-1 text-xs font-extrabold">
                      SOLD
                    </span>
                  )}
                </div>
              </div>

              {car.images.length > 1 && (
                <div className="p-3 flex gap-2.5 overflow-x-auto bg-slate-50 border-t border-slate-100">
                  {car.images.map((img, i) => (
                    <button
                      key={`${img}-${i}`}
                      type="button"
                      onClick={() => setActiveImage(i)}
                      className={`w-20 h-14 sm:w-24 sm:h-16 rounded-xl overflow-hidden border-2 shrink-0 ${
                        activeImage === i
                          ? "border-[#E63918]"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={img} alt="Thumbnail" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Key Features Multi-tag Grid */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
              <h2 className="font-display font-bold text-lg text-[#0B2559] mb-4">
                Key Features &amp; Equipment
              </h2>
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {car.features.map((feat) => (
                  <div
                    key={feat}
                    className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-700 bg-slate-50 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 border border-slate-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                    <span className="font-medium leading-snug">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* All Detailed Specifications (Client Checklist) */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-6">
              <h2 className="font-display font-bold text-lg text-[#0B2559]">
                Complete 200-Point Vehicle Specifications
              </h2>
              <div className="grid sm:grid-cols-2 gap-5">
                {specSections.map((sec) => (
                  <div
                    key={sec.title}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4"
                  >
                    <div className="flex items-center gap-2 font-display font-bold text-sm text-[#0B2559] mb-3">
                      <sec.icon className="w-4 h-4 text-[#E63918]" />
                      {sec.title}
                    </div>
                    <dl className="space-y-2 text-xs">
                      {sec.rows.map(([label, value]) => (
                        <div
                          key={label}
                          className="flex justify-between gap-2 pb-1.5 border-b border-slate-200/60 last:border-none"
                        >
                          <dt className="text-slate-500 font-medium shrink-0">{label}</dt>
                          <dd className="text-slate-900 font-bold text-right tabular-nums break-words">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>

              {car.descriptionHtml && (
                <div className="pt-4 border-t border-slate-100">
                  <h3 className="font-display font-bold text-base text-[#0B2559] mb-2">
                    Showroom Inspection Notes
                  </h3>
                  <div
                    className="text-sm text-slate-700 leading-relaxed space-y-2"
                    dangerouslySetInnerHTML={{ __html: car.descriptionHtml }}
                  />
                </div>
              )}
            </div>

            {/* Verified Customer Reviews + Submit Review */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
              <h2 className="font-display font-bold text-lg text-[#0B2559]">
                Buyer Reviews &amp; Ratings
              </h2>
              {initialReviews.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Be the first verified buyer to review this vehicle.
                </p>
              ) : (
                <div className="space-y-3">
                  {initialReviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl bg-slate-50 border border-slate-100 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-[#0B2559]">
                          {r.author_name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {r.rating}/5
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                        {r.comment}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={submitReview} className="pt-4 border-t border-slate-100 space-y-3">
                <h3 className="text-sm font-bold text-[#0B2559]">Leave a Review</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    placeholder="Your Name"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    aria-label="Rating"
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value={5}>5 Stars — Excellent</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Good</option>
                    <option value={2}>2 Stars — Fair</option>
                    <option value={1}>1 Star — Needs Improvement</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share your showroom visit or inspection experience..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#0B2559] text-white text-xs sm:text-sm font-bold"
                >
                  Submit Review
                </button>
                {revStatus && (
                  <p
                    role={revOk ? "status" : "alert"}
                    className={`text-xs font-semibold ${revOk ? "text-emerald-700" : "text-red-700"}`}
                  >
                    {revStatus}
                  </p>
                )}
              </form>
            </div>
          </div>

          {/* Right Sticky Pricing, EMI & Booking Column */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
            <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-md space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500 mb-1">
                  <span>{car.manufacturingYear}</span>
                  <span>•</span>
                  <span>{car.kmDriven.toLocaleString("en-IN")} km</span>
                  <span>•</span>
                  <span>{car.fuelType}</span>
                  <span>•</span>
                  <span>{car.transmission}</span>
                </div>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B2559]">
                  {car.brand} {car.model}
                </h1>
                <p className="text-sm font-medium text-slate-600">{car.variant}</p>
              </div>

              {/* Pricing Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {hasDiscount ? "Special Showroom Offer Price" : "Fixed Transparent Price"}
                </div>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="font-display font-extrabold text-3xl text-[#0B2559] tabular-nums">
                    {formatINR(activePrice)}
                  </span>
                  {hasDiscount && (
                    <span className="text-base text-slate-400 line-through tabular-nums">
                      {formatINR(car.fixedPrice)}
                    </span>
                  )}
                </div>
                {hasDiscount && (
                  <div className="inline-block rounded-lg bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-extrabold tabular-nums">
                    You Save {formatINR(car.fixedPrice - activePrice)}!
                  </div>
                )}
              </div>

              {/* Primary CTAs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enquire on WhatsApp
                </a>
                <a
                  href={buildTelUrl(primaryPhone)}
                  className="min-h-[48px] rounded-xl bg-[#0B2559] hover:bg-[#06183D] text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                >
                  <Phone className="w-4 h-4" />
                  Call {formatPhoneDisplay(primaryPhone)}
                </a>
              </div>

              {/* Interactive Re-Finance EMI Calculator */}
              {emiEnabled && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-[#0B2559] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Re-Finance EMI Calculator (9.75% p.a.)
                    </span>
                    <span className="font-display font-extrabold text-lg text-[#E63918] tabular-nums">
                      {formatINR(monthlyEmi)}/mo
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Down Payment ({downPct}%)</span>
                      <span className="font-bold tabular-nums">
                        {formatINR(Math.round((activePrice * downPct) / 100))}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={60}
                      step={5}
                      value={downPct}
                      onChange={(e) => setDownPct(Number(e.target.value))}
                      className="w-full accent-[#0B2559]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Loan Tenure</span>
                      <span className="font-bold">{tenureMonths} Months</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[24, 36, 48, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTenureMonths(m)}
                          className={`min-h-[36px] rounded-lg text-xs font-bold border ${
                            tenureMonths === m
                              ? "bg-[#0B2559] text-white border-[#0B2559]"
                              : "bg-white text-slate-700 border-slate-200"
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Book Test Drive / Token Reservation */}
              {bookingEnabled && car.status !== "sold" && (
                <form
                  onSubmit={submitBooking}
                  className="pt-4 border-t border-slate-100 space-y-3"
                >
                  <h3 className="font-display font-bold text-sm text-[#0B2559]">
                    Book Showroom Test Drive or Token Reserve
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBookType("test_drive")}
                      className={`min-h-[40px] rounded-xl text-xs font-bold border ${
                        bookType === "test_drive"
                          ? "bg-[#0B2559] text-white border-[#0B2559]"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      Free Test Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookType("token_reservation")}
                      className={`min-h-[40px] rounded-xl text-xs font-bold border ${
                        bookType === "token_reservation"
                          ? "bg-[#E63918] text-white border-[#E63918]"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      Token Hold (₹11,000)
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={bookName}
                    onChange={(e) => setBookName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="tel"
                      required
                      value={bookPhone}
                      onChange={(e) => setBookPhone(e.target.value)}
                      placeholder="Phone *"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                    />
                    <input
                      type="date"
                      required
                      min={todayIso()}
                      value={bookDate}
                      onChange={(e) => setBookDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <input
                    type="email"
                    value={bookEmail}
                    onChange={(e) => setBookEmail(e.target.value)}
                    placeholder="Email (Optional)"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm transition"
                  >
                    {bookType === "token_reservation"
                      ? "Reserve Vehicle (₹11,000 Refundable Token)"
                      : "Schedule Pandara Test Drive"}
                  </button>
                  {bookMsg && (
                    <p
                      role={bookOk ? "status" : "alert"}
                      className={`text-xs font-semibold rounded-xl p-3 border ${
                        bookOk
                          ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                          : "text-red-700 bg-red-50 border-red-200"
                      }`}
                    >
                      {bookMsg}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </StorefrontShell>
  );
}

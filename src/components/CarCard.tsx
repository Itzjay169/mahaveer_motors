"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Fuel,
  Gauge,
  Heart,
  MessageCircle,
  Palette,
  Settings2,
  Sparkles,
} from "lucide-react";
import { CarItem } from "@/lib/types";
import { buildWhatsAppUrl, calculateMonthlyEmi, formatINR } from "@/lib/format";
import { SpotlightCard } from "./react-bits/SpotlightCard";
import { toggleWishlistId, useWishlistIds } from "@/lib/wishlist";

interface CarCardProps {
  car: CarItem;
  whatsappNumber?: string;
}

export function CarCard({ car, whatsappNumber = "917751899701" }: CarCardProps) {
  const saved = useWishlistIds().includes(car.id);

  const toggleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlistId(car.id);
  };

  const hasDiscount =
    Boolean(car.discountedPrice) &&
    Number(car.discountedPrice) > 0 &&
    Number(car.discountedPrice) < car.fixedPrice;
  const activePrice = hasDiscount ? Number(car.discountedPrice) : car.fixedPrice;
  const discountPct = hasDiscount
    ? Math.round(((car.fixedPrice - activePrice) / car.fixedPrice) * 100)
    : 0;
  const emi = calculateMonthlyEmi(activePrice);

  const waMessage = `Namaste M/S Mahaveer Motors! I am interested in the ${car.manufacturingYear} ${car.brand} ${car.model} ${car.variant} (${car.kmDriven.toLocaleString("en-IN")} km, ${car.fuelType}) priced at ${formatINR(activePrice)}. Please share availability & inspection details.`;
  const waHref = buildWhatsAppUrl(whatsappNumber, waMessage);

  return (
    <SpotlightCard className="group rounded-xl sm:rounded-2xl bg-white border border-slate-200 hover:border-[#0B2559]/30 hover:shadow-lg transition-all duration-300 flex flex-col">
      {/* Media Container (Cars24 style) */}
      <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
        <Link href={`/cars/${car.slug}`} className="block w-full h-full">
          <img
            src={car.images[0] || "/images/cars/fortuner.jpg"}
            alt={`${car.manufacturingYear} ${car.brand} ${car.model} ${car.variant}`}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </Link>

        {/* Top-left overlay badges (right-11/14 ensures zero overlap with Wishlist heart) */}
        <div className="absolute top-2 left-2 right-11 sm:top-3 sm:left-3 sm:right-14 flex flex-wrap gap-1 sm:gap-1.5">
          {car.status === "sold" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/90 text-white px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold tracking-wide">
              SOLD OUT
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FACC15] text-[#0B2559] px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-extrabold shadow-xs">
              <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="sm:hidden">ASSURED</span>
              <span className="hidden sm:inline">MAHAVEER ASSURED</span>
            </span>
          )}
          {car.isFeatured && car.status !== "sold" && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#0B2559] text-white px-2.5 py-1 text-[11px] font-bold">
              <Sparkles className="w-3 h-3 text-[#FACC15]" />
              Featured
            </span>
          )}
          {hasDiscount && car.status !== "sold" && (
            <span className="inline-flex items-center rounded-full bg-[#E63918] text-white px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold">
              {discountPct}% OFF
            </span>
          )}
        </div>

        {/* Wishlist Heart */}
        <button
          type="button"
          onClick={toggleSave}
          aria-label={saved ? "Remove from wishlist" : "Save car to wishlist"}
          className={`absolute top-2 right-2 sm:top-3 sm:right-3 w-8 h-8 sm:min-w-[40px] sm:min-h-[40px] rounded-full flex items-center justify-center backdrop-blur-md transition shadow-xs ${
            saved
              ? "bg-[#E63918] text-white"
              : "bg-white/90 text-slate-700 hover:text-[#E63918]"
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${saved ? "fill-current" : ""}`} />
        </button>

        {/* Bottom-left reg code + owner */}
        <div className="absolute bottom-1.5 left-2 right-2 sm:bottom-2.5 sm:left-3 sm:right-3 flex items-center justify-between pointer-events-none">
          {car.registrationNumber && (
            <span className="rounded-md bg-slate-900/75 text-white px-1.5 py-0.5 sm:px-2 text-[9px] sm:text-[11px] font-semibold backdrop-blur-xs truncate max-w-full">
              {car.registrationNumber.slice(0, 5) || "OD-02"} • {car.ownership}
            </span>
          )}
        </div>
      </div>

      {/* Content Container */}
      <div className="p-2.5 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
        <div>
          <Link href={`/cars/${car.slug}`}>
            <h3 className="font-display font-bold text-xs sm:text-lg text-[#0B2559] group-hover:text-[#E63918] transition line-clamp-1">
              {car.manufacturingYear} {car.brand} {car.model}
            </h3>
          </Link>
          <p className="text-[10px] sm:text-xs font-medium text-slate-500 mt-0.5 line-clamp-1">
            {car.variant} • {car.bodyType}
          </p>

          {/* Cars24-style compact spec pills */}
          <div className="mt-2 sm:mt-3 flex flex-wrap gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 sm:px-2 sm:py-1 tabular-nums">
              <Gauge className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
              {car.kmDriven.toLocaleString("en-IN")} km
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 sm:px-2 sm:py-1">
              <Fuel className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
              {car.fuelType}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 sm:px-2 sm:py-1">
              <Settings2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
              {car.transmission}
            </span>
            {car.engineCc > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 tabular-nums">
                {car.engineCc} cc
              </span>
            )}
            <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              {car.exteriorColor}
            </span>
          </div>
        </div>

        {/* Pricing + CTA Footer */}
        <div className="pt-2.5 sm:pt-3 border-t border-slate-100">
          <div className="flex items-end justify-between gap-2 mb-2 sm:mb-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 sm:gap-2 flex-wrap">
                <span className="font-display font-extrabold text-sm sm:text-xl text-[#0B2559] tabular-nums">
                  {formatINR(activePrice)}
                </span>
                {hasDiscount && (
                  <span className="text-[10px] sm:text-xs text-slate-400 line-through tabular-nums">
                    {formatINR(car.fixedPrice)}
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-700 tabular-nums line-clamp-1">
                EMI {formatINR(emi)}/mo
                <span className="hidden sm:inline"> • Re-Finance Ready</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <Link
              href={`/cars/${car.slug}`}
              className="min-h-[38px] sm:min-h-[44px] px-1.5 rounded-lg sm:rounded-xl border border-[#0B2559] text-[#0B2559] hover:bg-[#0B2559] hover:text-white font-semibold text-[11px] sm:text-sm flex items-center justify-center transition"
            >
              <span className="sm:hidden">Details</span>
              <span className="hidden sm:inline">View Details</span>
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] sm:min-h-[44px] px-1.5 rounded-lg sm:rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-semibold text-[11px] sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 transition shadow-xs"
            >
              <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">Chat</span>
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
}

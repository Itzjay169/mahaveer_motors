import { getPublicCars, getPublicSiteContent } from "@/lib/server-content";
import { StorefrontShell } from "@/components/StorefrontShell";
import { CarCard } from "@/components/CarCard";
import { formatINR } from "@/lib/format";
import { BadgePercent, Sparkles, Tag } from "lucide-react";

export const dynamic = "force-dynamic";

export default function OffersPage() {
  const content = getPublicSiteContent();
  const cars = getPublicCars();
  const discountedCars = cars.filter(
    (c) =>
      c.status === "published" &&
      c.discountedPrice &&
      c.discountedPrice > 0 &&
      c.discountedPrice < c.fixedPrice
  );
  const waNumber = content.settings.whatsapp_config?.whatsappNumber || "917751899701";

  return (
    <StorefrontShell content={content}>
      <section className="bg-gradient-to-r from-[#0B2559] to-[#173D8B] text-white py-8 sm:py-12 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] text-[#0B2559] px-3 py-1 text-xs font-extrabold mb-3">
            <BadgePercent className="w-4 h-4" />
            SHOWROOM DEALS &amp; COUPONS
          </span>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl">
            Special Offers &amp; Discounted Cars
          </h1>
          <p className="text-sm sm:text-base text-slate-200 mt-2 max-w-2xl">
            Exclusive festive discounts, instant re-finance bonuses, and complimentary Car Spa packages at M/S Mahaveer Motors, Pandara, Bhubaneswar.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-8 sm:py-10 space-y-10 sm:space-y-12">
        {/* Promotional Campaigns */}
        {content.offers.length > 0 && (
          <div>
            <h2 className="font-display font-bold text-2xl text-[#0B2559] mb-5">
              Active Promotional Campaigns
            </h2>
            <div className="grid md:grid-cols-2 gap-6">
              {content.offers.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm flex flex-col sm:flex-row"
                >
                  <img
                    src={offer.image_url}
                    alt={offer.title}
                    className="sm:w-52 h-48 sm:h-auto object-cover shrink-0"
                  />
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="rounded-full bg-[#E63918] text-white px-2.5 py-0.5 text-[11px] font-bold">
                          {offer.badge_text}
                        </span>
                        {offer.discount_label && (
                          <span className="rounded-full bg-[#FACC15] text-[#0B2559] px-2.5 py-0.5 text-[11px] font-extrabold">
                            {offer.discount_label}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-lg text-[#0B2559]">
                        {offer.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                        {offer.subtitle}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>Valid until {offer.valid_until || "Limited Stock"}</span>
                      <span className="font-bold text-[#E63918] inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        Pandara Exclusive
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Coupons */}
        {content.coupons.length > 0 && (
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B2559] mb-4">
              Showroom Promo Codes
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {content.coupons.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl sm:rounded-2xl bg-white border-2 border-dashed border-[#0B2559]/30 p-3 sm:p-5 space-y-1.5 sm:space-y-2"
                >
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-bold text-[#E63918]">
                      <Tag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      COUPON
                    </span>
                    <span className="rounded-full bg-amber-100 text-[#0B2559] px-2 py-0.5 text-[10px] sm:text-xs font-extrabold">
                      {c.discount_type === "flat"
                        ? formatINR(c.discount_value)
                        : `${c.discount_value}%`}
                    </span>
                  </div>
                  <div className="font-display font-extrabold text-sm sm:text-xl text-[#0B2559] tracking-wide break-all">
                    {c.code}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 line-clamp-2">{c.title}</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-400">
                    Min {formatINR(c.min_car_price)} • Till {c.valid_until}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Discounted Cars Grid */}
        <div>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B2559] mb-4 sm:mb-5">
            Discounted Certified Vehicles ({discountedCars.length})
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
            {discountedCars.map((car) => (
              <CarCard key={car.id} car={car} whatsappNumber={waNumber} />
            ))}
          </div>
        </div>
      </div>
    </StorefrontShell>
  );
}

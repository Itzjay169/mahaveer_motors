"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Filter,
  LayoutGrid,
  MoveHorizontal,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { CarItem, SiteContentData } from "@/lib/types";
import { StorefrontShell } from "./StorefrontShell";
import { CarCard } from "./CarCard";
import { CarCarousel } from "./CarCarousel";
import { formatINR } from "@/lib/format";

interface CatalogClientProps {
  content: SiteContentData;
  initialCars: CarItem[];
}

const DEFAULT_PRICE_CEILING = 5_000_000;

/** Highest price in the stock, rounded up to the next lakh (never below the 50 lakh default). */
function getPriceCeiling(cars: CarItem[]): number {
  const highest = cars.reduce((max, car) => {
    const price = car.discountedPrice && car.discountedPrice > 0 ? car.discountedPrice : car.fixedPrice;
    return Math.max(max, price);
  }, 0);
  return Math.max(DEFAULT_PRICE_CEILING, Math.ceil(highest / 100_000) * 100_000);
}

/**
 * ?category= may be a category slug (home page tiles link with slugs such as "muv-mpv") or a
 * name. The filter works on names, so map either one to the canonical name.
 */
function resolveCategoryParam(
  param: string | null,
  categories: Array<{ name: string; slug: string }>
): string {
  if (!param) return "all";
  const wanted = param.trim().toLowerCase();
  const match = categories.find(
    (c) => c.slug.toLowerCase() === wanted || c.name.toLowerCase() === wanted
  );
  return match ? match.name : "all";
}

export function CatalogClient(props: CatalogClientProps) {
  const searchParams = useSearchParams();
  // The filter state is read from the URL once when the view mounts. Re-keying on the query
  // string makes links such as the header's "Saved" heart work while already on /cars.
  return <CatalogView key={searchParams.toString()} {...props} searchParams={searchParams} />;
}

function CatalogView({
  content,
  initialCars,
  searchParams,
}: CatalogClientProps & { searchParams: { get(name: string): string | null } }) {
  const priceCeiling = getPriceCeiling(initialCars);

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [brand, setBrand] = useState(searchParams.get("brand") || "all");
  const [category, setCategory] = useState(
    resolveCategoryParam(searchParams.get("category"), content.categories)
  );
  const [fuelType, setFuelType] = useState(searchParams.get("fuelType") || "all");
  const [transmission, setTransmission] = useState(
    searchParams.get("transmission") || "all"
  );
  const [color, setColor] = useState("all");
  const [minYear, setMinYear] = useState(searchParams.get("year") || "all");
  const [minPrice, setMinPrice] = useState(
    Number(searchParams.get("minPrice")) || 0
  );
  const [maxPrice, setMaxPrice] = useState(
    Number(searchParams.get("maxPrice")) || priceCeiling
  );
  const [maxKm, setMaxKm] = useState("all");
  const [onlyFeatured, setOnlyFeatured] = useState(
    searchParams.get("featured") === "true"
  );
  const [onlyDiscounted, setOnlyDiscounted] = useState(
    searchParams.get("discounted") === "true"
  );
  const [onlySaved, setOnlySaved] = useState(searchParams.get("saved") === "true");
  const [sort, setSort] = useState("latest");
  const [viewMode, setViewMode] = useState<"slide" | "grid">("slide");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem("mm_wishlist");
        setWishlistIds(raw ? (JSON.parse(raw) as number[]) : []);
      } catch {
        setWishlistIds([]);
      }
    };
    sync();
    window.addEventListener("mm-wishlist-change", sync);
    return () => window.removeEventListener("mm-wishlist-change", sync);
  }, []);

  const brands = useMemo(
    () => Array.from(new Set(initialCars.map((c) => c.brand))).sort(),
    [initialCars]
  );
  const colors = useMemo(
    () => Array.from(new Set(initialCars.map((c) => c.exteriorColor))).sort(),
    [initialCars]
  );
  const years = useMemo(
    () =>
      Array.from(new Set(initialCars.map((c) => c.manufacturingYear))).sort(
        (a, b) => b - a
      ),
    [initialCars]
  );

  const filteredCars = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = initialCars.filter((car) => {
      const price =
        car.discountedPrice && car.discountedPrice > 0
          ? car.discountedPrice
          : car.fixedPrice;
      if (query) {
        const hay = `${car.brand} ${car.model} ${car.variant} ${car.exteriorColor} ${car.fuelType} ${car.registrationNumber}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (brand !== "all" && car.brand.toLowerCase() !== brand.toLowerCase())
        return false;
      if (
        category !== "all" &&
        car.bodyType.toLowerCase() !== category.toLowerCase() &&
        car.categoryName.toLowerCase() !== category.toLowerCase()
      ) {
        return false;
      }
      if (fuelType !== "all" && car.fuelType !== fuelType) return false;
      if (transmission !== "all" && car.transmission !== transmission)
        return false;
      if (color !== "all" && car.exteriorColor !== color) return false;
      if (minYear !== "all" && car.manufacturingYear < Number(minYear))
        return false;
      if (price < minPrice || price > maxPrice) return false;
      if (maxKm !== "all" && car.kmDriven > Number(maxKm)) return false;
      if (onlyFeatured && !car.isFeatured) return false;
      if (
        onlyDiscounted &&
        !(
          car.discountedPrice &&
          car.discountedPrice > 0 &&
          car.discountedPrice < car.fixedPrice
        )
      ) {
        return false;
      }
      if (onlySaved && !wishlistIds.includes(car.id)) return false;
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const pa = a.discountedPrice || a.fixedPrice;
      const pb = b.discountedPrice || b.fixedPrice;
      if (sort === "price_asc") return pa - pb;
      if (sort === "price_desc") return pb - pa;
      if (sort === "newest") return b.manufacturingYear - a.manufacturingYear;
      if (sort === "km_asc") return a.kmDriven - b.kmDriven;
      return b.id - a.id;
    });
    return sorted;
  }, [
    initialCars,
    q,
    brand,
    category,
    fuelType,
    transmission,
    color,
    minYear,
    minPrice,
    maxPrice,
    maxKm,
    onlyFeatured,
    onlyDiscounted,
    onlySaved,
    sort,
    wishlistIds,
  ]);

  const resetFilters = () => {
    setQ("");
    setBrand("all");
    setCategory("all");
    setFuelType("all");
    setTransmission("all");
    setColor("all");
    setMinYear("all");
    setMinPrice(0);
    setMaxPrice(priceCeiling);
    setMaxKm("all");
    setOnlyFeatured(false);
    setOnlyDiscounted(false);
    setOnlySaved(false);
    setSort("latest");
  };

  const activeFilterCount = [
    brand !== "all",
    category !== "all",
    fuelType !== "all",
    transmission !== "all",
    color !== "all",
    minYear !== "all",
    minPrice > 0 || maxPrice < priceCeiling,
    maxKm !== "all",
    onlyFeatured,
    onlyDiscounted,
    onlySaved,
  ].filter(Boolean).length;

  const waNumber = content.settings.whatsapp_config?.whatsappNumber || "917751899701";

  // Rendered through a plain function call (not <FilterControls />): a component defined
  // inside another component is a brand-new type on every render, so React remounted the
  // whole panel on each keystroke and the price boxes lost focus after one character.
  const renderFilterControls = () => (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-base text-[#0B2559] flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#E63918]" />
          Filters {activeFilterCount > 0 && `(${activeFilterCount})`}
        </h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-bold text-[#E63918] hover:underline inline-flex items-center gap-1 min-h-[36px]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Clear All
        </button>
      </div>

      {/* Price Slider */}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
          <span>Max Budget</span>
          <span className="text-[#0B2559] tabular-nums">{formatINR(maxPrice)}</span>
        </div>
        <input
          type="range"
          min={300000}
          max={priceCeiling}
          step={100000}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#0B2559]"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            aria-label="Minimum Price"
            // empty (showing the "Min ₹" hint) instead of a literal 0, which made typing "12"
            // produce "012" in the box
            value={minPrice === 0 ? "" : minPrice}
            onChange={(e) => setMinPrice(Number(e.target.value) || 0)}
            placeholder="Min ₹"
            className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
          />
          <input
            type="number"
            aria-label="Maximum Price"
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value) || priceCeiling)}
            placeholder="Max ₹"
            className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Brand */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">Brand</label>
        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Brands</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {/* Category */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Categories</option>
          {content.categories.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Manufacturing Year */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">
          Manufacturing Year (From)
        </label>
        <select
          value={minYear}
          onChange={(e) => setMinYear(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">Any Year</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y} &amp; Newer
            </option>
          ))}
        </select>
      </div>

      {/* Fuel Type */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">Fuel Type</label>
        <div className="flex flex-wrap gap-1.5">
          {["all", "Petrol", "Diesel", "Electric", "CNG", "Hybrid"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFuelType(f)}
              className={`min-h-[38px] px-3 rounded-full text-xs font-bold border transition ${
                fuelType === f
                  ? "bg-[#0B2559] text-white border-[#0B2559]"
                  : "bg-white text-slate-700 border-slate-200 hover:border-[#0B2559]"
              }`}
            >
              {f === "all" ? "All" : f}
            </button>
          ))}
        </div>
      </div>

      {/* Transmission */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">Transmission</label>
        <div className="flex flex-wrap gap-1.5">
          {["all", "Manual", "Automatic", "AMT", "CVT", "DCT"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTransmission(t)}
              className={`min-h-[38px] px-3 rounded-full text-xs font-bold border transition ${
                transmission === t
                  ? "bg-[#0B2559] text-white border-[#0B2559]"
                  : "bg-white text-slate-700 border-slate-200 hover:border-[#0B2559]"
              }`}
            >
              {t === "all" ? "All" : t}
            </button>
          ))}
        </div>
      </div>

      {/* KM Driven */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">
          Kilometers Driven
        </label>
        <select
          value={maxKm}
          onChange={(e) => setMaxKm(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">Any Kilometers</option>
          <option value="20000">Under 20,000 km</option>
          <option value="35000">Under 35,000 km</option>
          <option value="50000">Under 50,000 km</option>
          <option value="80000">Under 80,000 km</option>
        </select>
      </div>

      {/* Exterior Color */}
      <div className="space-y-1.5 border-t border-slate-100 pt-4">
        <label className="text-xs font-bold text-slate-700 block">Color</label>
        <select
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Colors</option>
          {colors.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <StorefrontShell content={content}>
      <div className="bg-[#0B2559] text-white py-6 sm:py-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
              Certified Used Cars in Bhubaneswar
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              200-Point Inspected • Transparent Fixed &amp; Offer Prices • Instant Re-Finance
            </p>
          </div>

          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search brand, model, color or Reg No..."
              className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-white text-slate-900 text-sm focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
        {/* Top Quick Pills + Sort Bar (Cars24 style) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden shrink-0 min-h-[42px] px-3.5 rounded-full bg-[#0B2559] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Filter className="w-3.5 h-3.5" />
              Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => setOnlyFeatured((v) => !v)}
              className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-xs font-bold border transition ${
                onlyFeatured
                  ? "bg-[#FACC15] text-[#0B2559] border-[#FACC15]"
                  : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              Featured Only
            </button>
            <button
              type="button"
              onClick={() => setOnlyDiscounted((v) => !v)}
              className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-xs font-bold border transition ${
                onlyDiscounted
                  ? "bg-[#E63918] text-white border-[#E63918]"
                  : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              Active Offers
            </button>
            <button
              type="button"
              onClick={() => setOnlySaved((v) => !v)}
              className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-xs font-bold border transition ${
                onlySaved
                  ? "bg-[#0B2559] text-white border-[#0B2559]"
                  : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              Saved ({wishlistIds.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <span className="text-xs font-bold text-slate-500">
              Showing {filteredCars.length} car{filteredCars.length === 1 ? "" : "s"}
            </span>
            <SegmentedControl
              value={viewMode}
              onChange={(val) => setViewMode(val === "grid" ? "grid" : "slide")}
              label="Car layout view mode"
              size="sm"
            >
              <SegmentedControlItem
                value="slide"
                label="Slide"
                icon={<MoveHorizontal className="w-3.5 h-3.5" />}
              />
              <SegmentedControlItem
                value="grid"
                label="Grid"
                icon={<LayoutGrid className="w-3.5 h-3.5" />}
              />
            </SegmentedControl>
            <select
              aria-label="Sort vehicles"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#0B2559]"
            >
              <option value="latest">Sort: Latest Added</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Year: Newest First</option>
              <option value="km_asc">Lowest Kilometers</option>
            </select>
          </div>
        </div>

        {/* 2-Column Catalog Layout */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Sticky Desktop Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-28 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
            {renderFilterControls()}
          </aside>

          {/* Product Display (Slide Carousel or Grid) */}
          <div className="lg:col-span-9 min-w-0">
            {filteredCars.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 sm:p-12">
                <EmptyState
                  title="No cars match your current filters"
                  description="Try widening your budget or clearing some filter selections."
                  actions={
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="min-h-[44px] px-5 rounded-xl bg-[#0B2559] text-white text-sm font-bold"
                    >
                      Reset All Filters
                    </button>
                  }
                />
              </div>
            ) : viewMode === "slide" ? (
              <CarCarousel
                cars={filteredCars}
                whatsappNumber={waNumber}
                label="Certified Used Cars Catalog"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {filteredCars.map((car) => (
                  <CarCard key={car.id} car={car} whatsappNumber={waNumber} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer (Astryx top-layer <dialog>) */}
      <Drawer
        isOpen={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        side="end"
        width={340}
        label="Filter Vehicles"
        className="lg:hidden bg-white text-slate-900"
      >
        <Layout
          header={
            <DrawerHeader
              title="Filter Vehicles"
              hasDivider
              onOpenChange={setMobileFiltersOpen}
            />
          }
          content={
            <LayoutContent padding={4}>
              {renderFilterControls()}
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider padding={4} className="bg-slate-50">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full min-h-[46px] rounded-xl bg-[#E63918] text-white font-bold text-sm"
              >
                Show {filteredCars.length} Cars
              </button>
            </LayoutFooter>
          }
        />
      </Drawer>
    </StorefrontShell>
  );
}

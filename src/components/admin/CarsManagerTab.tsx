"use client";

import React, { useState } from "react";
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { CarItem } from "@/lib/types";
import { formatINR } from "@/lib/format";
import { callApi, Notice, NoticeBanner } from "./adminApi";

interface CategoryItem {
  id: number;
  name: string;
}

const COMMON_FEATURES = [
  "ABS with EBD",
  "Dual / 6+ Airbags",
  "Panoramic Sunroof",
  "Electric Sunroof",
  "Apple CarPlay & Android Auto",
  "360° Camera",
  "Reverse Parking Camera",
  "Alloy Wheels",
  "Ventilated Seats",
  "Cruise Control",
  "4x4 Drive Modes",
  "Automatic Climate Control",
  "Push Button Start",
  "Wireless Charging",
  "LED Headlamps",
];

const emptyForm = {
  brand: "",
  model: "",
  variant: "",
  categoryId: "" as string | number,
  manufacturingYear: 2023,
  engineCc: 1498,
  cylinders: 4,
  power: "115 bhp",
  torque: "250 Nm",
  fuelType: "Petrol",
  mileage: "18.5 km/l",
  transmission: "Manual",
  kmDriven: 25000,
  ownership: "1st Owner",
  exteriorColor: "Pearl White",
  interiorColor: "Black & Beige",
  bodyType: "SUV",
  doors: 5,
  seatingCapacity: 5,
  registrationNumber: "OD-02-",
  insuranceStatus: "Comprehensive Valid",
  rcStatus: "Original Smart RC Ready",
  carCondition: "Certified Excellent",
  serviceHistory: "Authorized Service History Available",
  fixedPrice: 950000,
  discountedPrice: "",
  descriptionHtml: "",
  features: ["ABS with EBD", "Reverse Parking Camera"],
  images: ["/images/cars/creta.jpg"],
  status: "published" as "published" | "draft" | "sold" | "unpublished",
  isFeatured: false,
};

export function CarsManagerTab({
  cars,
  categories,
  onRefresh,
}: {
  cars: CarItem[];
  categories: CategoryItem[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState<Notice>(null);
  const [customFeature, setCustomFeature] = useState("");

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      categoryId: categories[0]?.id || "",
    });
    setShowForm(true);
    setStatusMsg(null);
  };

  const openEdit = (car: CarItem) => {
    setEditingId(car.id);
    setForm({
      brand: car.brand,
      model: car.model,
      variant: car.variant,
      categoryId: car.categoryId || "",
      manufacturingYear: car.manufacturingYear,
      engineCc: car.engineCc,
      cylinders: car.cylinders,
      power: car.power,
      torque: car.torque,
      fuelType: car.fuelType,
      mileage: car.mileage,
      transmission: car.transmission,
      kmDriven: car.kmDriven,
      ownership: car.ownership,
      exteriorColor: car.exteriorColor,
      interiorColor: car.interiorColor,
      bodyType: car.bodyType,
      doors: car.doors,
      seatingCapacity: car.seatingCapacity,
      registrationNumber: car.registrationNumber,
      insuranceStatus: car.insuranceStatus,
      rcStatus: car.rcStatus,
      carCondition: car.carCondition,
      serviceHistory: car.serviceHistory,
      fixedPrice: car.fixedPrice,
      discountedPrice: car.discountedPrice ? String(car.discountedPrice) : "",
      descriptionHtml: car.descriptionHtml,
      features: car.features,
      images: car.images,
      status: car.status as "published" | "draft" | "sold" | "unpublished",
      isFeatured: car.isFeatured,
    });
    setShowForm(true);
    setStatusMsg(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg(data.error || "Image upload failed");
        return;
      }
      setForm((prev) => {
        // The stock Creta photo is only a placeholder for a brand-new car. (The old check
        // dropped any "creta.jpg", so adding a photo to the real Creta deleted its picture.)
        const onlyPlaceholder =
          !editingId && prev.images.length === 1 && prev.images[0] === "/images/cars/creta.jpg";
        return { ...prev, images: [...(onlyPlaceholder ? [] : prev.images), ...data.urls] };
      });
    } catch {
      setStatusMsg("Image upload failed. Please check your connection and try again.");
    } finally {
      setUploading(false);
      e.target.value = ""; // allow choosing the same file again after a failure
    }
  };

  const toggleFeature = (feat: string) => {
    setForm((prev) => ({
      ...prev,
      features: prev.features.includes(feat)
        ? prev.features.filter((f) => f !== feat)
        : [...prev.features, feat],
    }));
  };

  const saveCar = async (overrideStatus?: "published" | "draft" | "sold" | "unpublished") => {
    setStatusMsg(null);
    const payload = {
      ...form,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      discountedPrice: form.discountedPrice ? Number(form.discountedPrice) : null,
      status: overrideStatus || form.status,
    };
    const url = editingId ? `/api/cars/${editingId}` : "/api/cars";
    const method = editingId ? "PATCH" : "POST";
    const result = await callApi(url, method, payload);
    if (!result.ok) {
      setStatusMsg(result.error || "Failed to save car");
      return;
    }
    setShowForm(false);
    setListNotice({ ok: true, text: editingId ? "Vehicle updated." : "Vehicle added." });
    onRefresh();
  };

  const quickPatch = async (id: number, patch: { status?: string; isFeatured?: boolean }) => {
    const result = await callApi(`/api/cars/${id}`, "PATCH", patch);
    setListNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the vehicle." });
    onRefresh();
  };

  const deleteCar = async (id: number) => {
    if (!confirm("Delete this vehicle permanently?")) return;
    const result = await callApi(`/api/cars/${id}`, "DELETE");
    setListNotice(result.ok ? { ok: true, text: "Vehicle deleted." } : { ok: false, text: result.error || "Could not delete the vehicle." });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#0B2559]">
            Vehicle Inventory &amp; Featured Manager ({cars.length})
          </h2>
          <p className="text-xs text-slate-500">
            Add new vehicles, upload photos, toggle Publish/Draft/Sold/Featured status in one click.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-5 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm inline-flex items-center gap-2 transition"
        >
          <Plus className="w-4 h-4" />
          Add New Car
        </button>
      </div>

      <NoticeBanner notice={listNotice} />

      {showForm && (
        <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-md space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-display font-bold text-lg text-[#0B2559]">
              {editingId ? "Edit Vehicle Details" : "Add New Vehicle to Showroom"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-sm">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Brand *</label>
              <input
                type="text"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g. Toyota, Hyundai"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Model *</label>
              <input
                type="text"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="e.g. Fortuner, Creta"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Variant</label>
              <input
                type="text"
                value={form.variant}
                onChange={(e) => setForm({ ...form, variant: e.target.value })}
                placeholder="e.g. SX (O) AT"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Year Selector, Engine CC, Fuel Type, Transmission */}
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Manufacturing Year
              </label>
              <select
                value={form.manufacturingYear}
                onChange={(e) =>
                  setForm({ ...form, manufacturingYear: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                {Array.from({ length: 20 }, (_, i) => 2026 - i).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Engine CC (Number)
              </label>
              <input
                type="number"
                value={form.engineCc}
                onChange={(e) => setForm({ ...form, engineCc: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Fuel Type</label>
              <select
                value={form.fuelType}
                onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                {["Petrol", "Diesel", "CNG", "Electric", "Hybrid"].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Transmission</label>
              <select
                value={form.transmission}
                onChange={(e) => setForm({ ...form, transmission: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                {["Manual", "Automatic", "AMT", "CVT", "DCT"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* KM Driven, Mileage, Exterior Color, Interior Color */}
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">KM Driven</label>
              <input
                type="number"
                value={form.kmDriven}
                onChange={(e) => setForm({ ...form, kmDriven: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Mileage Text</label>
              <input
                type="text"
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                placeholder="18.4 km/l"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Exterior Color</label>
              <input
                type="text"
                value={form.exteriorColor}
                onChange={(e) => setForm({ ...form, exteriorColor: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Interior Color</label>
              <input
                type="text"
                value={form.interiorColor}
                onChange={(e) => setForm({ ...form, interiorColor: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>

            {/* Seating Capacity, Ownership, Reg No, Insurance */}
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Seating Capacity
              </label>
              <input
                type="number"
                value={form.seatingCapacity}
                onChange={(e) =>
                  setForm({ ...form, seatingCapacity: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Ownership</label>
              <select
                value={form.ownership}
                onChange={(e) => setForm({ ...form, ownership: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                {["1st Owner", "2nd Owner", "3rd Owner", "4th+ Owner"].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Registration Number
              </label>
              <input
                type="text"
                value={form.registrationNumber}
                onChange={(e) =>
                  setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 uppercase"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Insurance Status
              </label>
              <select
                value={form.insuranceStatus}
                onChange={(e) => setForm({ ...form, insuranceStatus: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Comprehensive Valid">Comprehensive Valid</option>
                <option value="Zero-Dep Valid">Zero-Dep Valid</option>
                <option value="Third Party Valid">Third Party Valid</option>
                <option value="Expired - Renew Before Delivery">
                  Expired - Renew Before Delivery
                </option>
              </select>
            </div>

            {/* Condition, Body Type, Fixed Price, Discounted Price */}
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Car Condition</label>
              <select
                value={form.carCondition}
                onChange={(e) => setForm({ ...form, carCondition: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Showroom Mint (200-Point Checked)">Showroom Mint</option>
                <option value="Certified Excellent">Certified Excellent</option>
                <option value="Very Good">Very Good</option>
                <option value="Well Maintained">Well Maintained</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Body Type</label>
              <input
                type="text"
                value={form.bodyType}
                onChange={(e) => setForm({ ...form, bodyType: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Fixed Price (₹) *
              </label>
              <input
                type="number"
                value={form.fixedPrice}
                onChange={(e) => setForm({ ...form, fixedPrice: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Discounted Price (₹ Optional)
              </label>
              <input
                type="number"
                value={form.discountedPrice}
                onChange={(e) => setForm({ ...form, discountedPrice: e.target.value })}
                placeholder="Leave blank if fixed"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          {/* Car Description Editor */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-600">
                Car Description (Rich HTML/Text Editor)
              </label>
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      descriptionHtml: `${p.descriptionHtml} <strong>200-Point Inspected</strong> `,
                    }))
                  }
                  className="px-2 py-0.5 rounded border border-slate-200 font-bold"
                >
                  +Bold Highlight
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={form.descriptionHtml}
              onChange={(e) => setForm({ ...form, descriptionHtml: e.target.value })}
              placeholder="Write detailed showroom notes, service history, tyre condition, and re-finance eligibility..."
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {/* Multi-Select Car Features */}
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-2">
              Car Features (Multi-select)
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {COMMON_FEATURES.map((feat) => {
                const active = form.features.includes(feat);
                return (
                  <button
                    key={feat}
                    type="button"
                    onClick={() => toggleFeature(feat)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1 ${
                      active
                        ? "bg-[#0B2559] text-white border-[#0B2559]"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    {feat}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 max-w-sm">
              <input
                type="text"
                value={customFeature}
                onChange={(e) => setCustomFeature(e.target.value)}
                placeholder="Add custom feature..."
                className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (customFeature.trim()) {
                    setForm((p) => ({
                      ...p,
                      features: [...p.features, customFeature.trim()],
                    }));
                    setCustomFeature("");
                  }
                }}
                className="px-3 rounded-lg bg-slate-800 text-white text-xs font-bold"
              >
                Add
              </button>
            </div>
          </div>

          {/* Multiple Image Upload (Secured Server Storage) */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-600 block">
              Car Images (Multiple Upload — JPEG/PNG/WEBP, max 5MB each)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="min-h-[42px] px-4 rounded-xl border border-dashed border-[#0B2559] bg-blue-50/40 text-[#0B2559] text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-blue-50">
                <Upload className="w-4 h-4" />
                {uploading ? "Uploading..." : "Upload Car Photos"}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2559]">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                />
                Mark as Featured Vehicle
              </label>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {form.images.map((img, i) => (
                <div
                  key={`${img}-${i}`}
                  className="relative w-24 h-16 rounded-lg overflow-hidden border border-slate-200"
                >
                  <img src={img} alt="Uploaded car" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        images: p.images.filter((_, idx) => idx !== i),
                      }))
                    }
                    className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full w-5 h-5 text-[10px] font-bold"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {statusMsg && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {statusMsg}
            </p>
          )}

          {/* Action Controls: Publish / Save as Draft / Mark as Sold */}
          <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => saveCar("published")}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm"
            >
              Publish Vehicle
            </button>
            <button
              type="button"
              onClick={() => saveCar("draft")}
              className="min-h-[44px] px-5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm"
            >
              Save as Draft
            </button>
            <button
              type="button"
              onClick={() => saveCar("sold")}
              className="min-h-[44px] px-5 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-xs sm:text-sm"
            >
              Mark as Sold
            </button>
          </div>
        </div>
      )}

      {/* Inventory Table / Mobile Cards */}
      <div className="space-y-3">
        {cars.map((car) => (
          <div
            key={car.id}
            className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs"
          >
            <div className="flex items-center gap-4">
              <img
                src={car.images[0]}
                alt={car.model}
                className="w-24 h-16 rounded-xl object-cover shrink-0 border border-slate-200"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-bold text-base text-[#0B2559]">
                    {car.manufacturingYear} {car.brand} {car.model}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      car.status === "published"
                        ? "bg-emerald-100 text-emerald-800"
                        : car.status === "sold"
                        ? "bg-red-100 text-red-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {car.status}
                  </span>
                  {car.isFeatured && (
                    <span className="rounded-full bg-[#FACC15] text-[#0B2559] px-2.5 py-0.5 text-[10px] font-extrabold">
                      FEATURED
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {car.variant} • {car.fuelType} • {car.transmission} •{" "}
                  {car.kmDriven.toLocaleString("en-IN")} km • {car.registrationNumber}
                </p>
                <div className="text-sm font-extrabold text-[#0B2559] tabular-nums mt-1">
                  {formatINR(car.discountedPrice || car.fixedPrice)}
                  {car.discountedPrice && (
                    <span className="ml-2 text-xs text-slate-400 line-through font-normal">
                      {formatINR(car.fixedPrice)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  quickPatch(car.id, {
                    status: car.status === "published" ? "unpublished" : "published",
                  })
                }
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
              >
                {car.status === "published" ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Unpublish
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Publish
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => quickPatch(car.id, { isFeatured: !car.isFeatured })}
                className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {car.isFeatured ? "Unfeature" : "Feature"}
              </button>
              <button
                type="button"
                onClick={() => quickPatch(car.id, { status: "sold" })}
                className="min-h-[38px] px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700"
              >
                Mark Sold
              </button>
              <button
                type="button"
                onClick={() => openEdit(car)}
                className="min-h-[38px] px-3 rounded-xl bg-[#0B2559] text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => deleteCar(car.id)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-red-600 hover:bg-red-50 text-xs font-bold inline-flex items-center"
                aria-label="Delete vehicle"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

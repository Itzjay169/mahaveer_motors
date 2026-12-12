"use client";

import React, { useState } from "react";
import { Plus, Save, Trash2, Upload } from "lucide-react";
import { SiteContentData } from "@/lib/types";
import { callApi, Notice, NoticeBanner } from "./adminApi";

export function CmsSettingsTab({
  cmsData,
  onRefresh,
}: {
  cmsData: {
    settings: SiteContentData["settings"];
    banners: SiteContentData["banners"];
    categories: SiteContentData["categories"];
    gallery: SiteContentData["gallery"];
  } | null;
  onRefresh: () => void;
}) {
  const [company, setCompany] = useState(
    cmsData?.settings.company_profile || {
      companyName: "M/S Mahaveer Motors",
      proprietorName: "Jilu Prusty",
      tagline: "A Complete Unit of Old Car Sale & Purchase",
      secondaryTagline: "Re-Finance Facility Available • Car Spa, Polish & Service",
      city: "Bhubaneswar",
      address: "New Cuttack Puri Bypass, Pandara, Bhubaneswar - 751010, Odisha",
      website: "www.mahaveermotorspandrabbsr.com",
      email: "dkprusty40989@gmail.com",
      primaryPhone: "7751899701",
      secondaryPhone: "8249260969",
      workingHours: "Mon – Sun: 9:30 AM – 8:30 PM",
    }
  );
  const [about, setAbout] = useState(
    cmsData?.settings.about_us || {
      headline: "",
      story: "",
      highlights: [],
      yearsExperience: "12+",
      carsDelivered: "1,850+",
      happyFamilies: "1,700+",
    }
  );
  const [wa, setWa] = useState(
    cmsData?.settings.whatsapp_config || {
      enabled: true,
      whatsappNumber: "917751899701",
      secondaryNumber: "918249260969",
      defaultGreeting: "",
      buttonLabel: "Chat on WhatsApp",
    }
  );
  const [social, setSocial] = useState(
    cmsData?.settings.social_links || {
      facebook: "",
      instagram: "",
      youtube: "",
      googleMaps: "",
    }
  );

  // Add Banner form
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSub, setBannerSub] = useState("");
  const [bannerImg, setBannerImg] = useState("/images/cars/fortuner.jpg");

  // Add Category form
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Add Gallery form
  const [galTitle, setGalTitle] = useState("");
  const [galCat, setGalCat] = useState("showroom");
  const [galImg, setGalImg] = useState("/images/cars/creta.jpg");
  const [galCap, setGalCap] = useState("");

  const [notice, setNotice] = useState<Notice>(null);

  const fail = (result: { error?: string }, fallback: string) =>
    setNotice({ ok: false, text: result.error || fallback });

  const saveSettingsGroup = async (key: string, value: unknown) => {
    setNotice(null);
    const result = await callApi("/api/admin/content", "PATCH", { section: "settings", key, value });
    if (!result.ok) return fail(result, "Could not save these settings.");
    setNotice({ ok: true, text: `Saved ${key.replace("_", " ")} instantly!` });
    onRefresh();
  };

  const uploadSingle = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (url: string) => void
  ) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const fd = new FormData();
      fd.append("files", f);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.urls?.[0]) cb(data.urls[0]);
      else setNotice({ ok: false, text: data.error || "Image upload failed." });
    } catch {
      setNotice({ ok: false, text: "Image upload failed. Please check your connection." });
    }
    e.target.value = "";
  };

  const createBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/content", "POST", {
      section: "banner",
      title: bannerTitle,
      subtitle: bannerSub,
      imageUrl: bannerImg,
    });
    if (!result.ok) return fail(result, "Could not create the banner.");
    setNotice({ ok: true, text: "Banner created." });
    setBannerTitle("");
    setBannerSub("");
    onRefresh();
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/content", "POST", {
      section: "category",
      name: catName,
      description: catDesc,
    });
    if (!result.ok) return fail(result, "Could not create the category.");
    setNotice({ ok: true, text: "Category created." });
    setCatName("");
    setCatDesc("");
    onRefresh();
  };

  const createGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/content", "POST", {
      section: "gallery",
      title: galTitle,
      category: galCat,
      imageUrl: galImg,
      caption: galCap,
    });
    if (!result.ok) return fail(result, "Could not add the gallery item.");
    setNotice({ ok: true, text: "Gallery item added." });
    setGalTitle("");
    setGalCap("");
    onRefresh();
  };

  const toggleItem = async (section: string, id: number, isActive: boolean) => {
    const result = await callApi("/api/admin/content", "PATCH", { section, id, isActive });
    if (!result.ok) fail(result, "Could not update the item.");
    onRefresh();
  };

  const deleteItem = async (section: string, id: number) => {
    const result = await callApi("/api/admin/content", "DELETE", { section, id });
    if (!result.ok) fail(result, "Could not delete the item.");
    onRefresh();
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />

      {/* 1. Contact, Owner & Social Settings */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-lg text-[#0B2559]">
            Contact, Proprietor &amp; Social Media Settings
          </h3>
          <button
            type="button"
            onClick={() => saveSettingsGroup("company_profile", company)}
            className="min-h-[40px] px-4 rounded-xl bg-[#0B2559] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save Contact Info
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <input
            value={company.companyName}
            onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
            placeholder="Company Name"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.proprietorName}
            onChange={(e) => setCompany({ ...company, proprietorName: e.target.value })}
            placeholder="Proprietor Name"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.email}
            onChange={(e) => setCompany({ ...company, email: e.target.value })}
            placeholder="Email"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.primaryPhone}
            onChange={(e) => setCompany({ ...company, primaryPhone: e.target.value })}
            placeholder="Primary Mobile"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.secondaryPhone}
            onChange={(e) => setCompany({ ...company, secondaryPhone: e.target.value })}
            placeholder="Secondary Mobile"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.workingHours}
            onChange={(e) => setCompany({ ...company, workingHours: e.target.value })}
            placeholder="Working Hours"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={company.address}
            onChange={(e) => setCompany({ ...company, address: e.target.value })}
            placeholder="Showroom Address"
            className="sm:col-span-2 lg:col-span-3 min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-3 pt-2 text-sm">
          <input
            value={social.facebook}
            onChange={(e) => setSocial({ ...social, facebook: e.target.value })}
            placeholder="Facebook URL"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={social.instagram}
            onChange={(e) => setSocial({ ...social, instagram: e.target.value })}
            placeholder="Instagram URL"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200"
          />
          <button
            type="button"
            onClick={() => saveSettingsGroup("social_links", social)}
            className="min-h-[40px] px-4 rounded-xl border border-[#0B2559] text-[#0B2559] font-bold text-xs"
          >
            Save Social Links
          </button>
        </div>
      </div>

      {/* 2. WhatsApp Click-to-Chat Configuration */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-lg text-[#0B2559]">
            WhatsApp Click-to-Chat Configuration
          </h3>
          <button
            type="button"
            onClick={() => saveSettingsGroup("whatsapp_config", wa)}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save WhatsApp Settings
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <input
            value={wa.whatsappNumber}
            onChange={(e) => setWa({ ...wa, whatsappNumber: e.target.value })}
            placeholder="WhatsApp Number with country code (e.g. 917751899701)"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={wa.buttonLabel}
            onChange={(e) => setWa({ ...wa, buttonLabel: e.target.value })}
            placeholder="Floating Button Label"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={wa.defaultGreeting}
            onChange={(e) => setWa({ ...wa, defaultGreeting: e.target.value })}
            placeholder="Default pre-filled greeting"
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={wa.enabled}
              onChange={(e) => setWa({ ...wa, enabled: e.target.checked })}
            />
            Enable Floating WhatsApp Button on Storefront
          </label>
        </div>
      </div>

      {/* 3. About Us Content */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-lg text-[#0B2559]">
            About Us Website Content
          </h3>
          <button
            type="button"
            onClick={() => saveSettingsGroup("about_us", about)}
            className="min-h-[40px] px-4 rounded-xl bg-[#0B2559] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save About Us
          </button>
        </div>
        <input
          value={about.headline}
          onChange={(e) => setAbout({ ...about, headline: e.target.value })}
          placeholder="About Us Headline"
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
        />
        <textarea
          rows={3}
          value={about.story}
          onChange={(e) => setAbout({ ...about, story: e.target.value })}
          className="w-full p-3 rounded-xl border border-slate-200 text-sm"
        />
      </div>

      {/* 4. Homepage Banner Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559]">
          Homepage Banner Management
        </h3>
        <form onSubmit={createBanner} className="grid sm:grid-cols-3 gap-3 text-sm">
          <input
            required
            value={bannerTitle}
            onChange={(e) => setBannerTitle(e.target.value)}
            placeholder="Banner Headline *"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            value={bannerSub}
            onChange={(e) => setBannerSub(e.target.value)}
            placeholder="Subtitle"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <div className="flex gap-2">
            <label className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Photo
              <input
                type="file"
                accept="image/*"
                onChange={(e) => uploadSingle(e, setBannerImg)}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-[#E63918] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add Banner
            </button>
          </div>
        </form>
        <div className="space-y-2">
          {(cmsData?.banners || []).map((b) => (
            <div
              key={b.id}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <img src={b.image_url} alt={b.title} className="w-16 h-10 rounded object-cover" />
                <div>
                  <div className="font-bold text-[#0B2559]">{b.title}</div>
                  <div className="text-slate-500 line-clamp-1">{b.subtitle}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleItem("banner", b.id, b.is_active !== 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  {b.is_active === 1 ? "Active" : "Inactive"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem("banner", b.id)}
                  className="p-1.5 text-red-600"
                  aria-label="Delete banner"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Manage Car Categories + Gallery Management */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h3 className="font-display font-bold text-lg text-[#0B2559]">
            Manage Car Categories
          </h3>
          <form onSubmit={createCategory} className="flex gap-2 text-sm">
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name (e.g. Electric)"
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#0B2559] text-white text-xs font-bold"
            >
              Add
            </button>
          </form>
          <div className="space-y-2">
            {(cmsData?.categories || []).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                <span className="font-bold text-[#0B2559]">{c.name}</span>
                <button
                  type="button"
                  onClick={() => deleteItem("category", c.id)}
                  className="text-red-600 p-1"
                  aria-label="Delete category"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h3 className="font-display font-bold text-lg text-[#0B2559]">
            Website Gallery Management
          </h3>
          <form onSubmit={createGallery} className="space-y-2 text-sm">
            <div className="flex gap-2">
              <input
                required
                value={galTitle}
                onChange={(e) => setGalTitle(e.target.value)}
                placeholder="Photo Title *"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200"
              />
              <select
                value={galCat}
                onChange={(e) => setGalCat(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                <option value="showroom">Showroom</option>
                <option value="car_spa">Car Spa</option>
                <option value="deliveries">Deliveries</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={galCap}
                onChange={(e) => setGalCap(e.target.value)}
                placeholder="Caption"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200"
              />
              <label className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => uploadSingle(e, setGalImg)}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#E63918] text-white text-xs font-bold"
              >
                Add
              </button>
            </div>
          </form>
          <div className="grid grid-cols-2 gap-2">
            {(cmsData?.gallery || []).map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-between p-2 gap-2"
              >
                <img src={g.image_url} alt={g.title} className="w-12 h-10 rounded object-cover" />
                <span className="text-[11px] font-bold text-[#0B2559] truncate flex-1">
                  {g.title}
                </span>
                <button
                  type="button"
                  onClick={() => deleteItem("gallery", g.id)}
                  className="text-red-600 p-1"
                  aria-label="Delete gallery item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

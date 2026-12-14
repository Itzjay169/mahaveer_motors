"use client";

import React, { useState } from "react";
import {
  Clock,
  LifeBuoy,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { SiteContentData } from "@/lib/types";
import { notifyLiveChange } from "@/lib/live-sync";
import { buildWhatsAppUrl, formatPhoneDisplay } from "@/lib/format";
import { StorefrontShell } from "./StorefrontShell";

export function ContactClient({ content }: { content: SiteContentData }) {
  const [tab, setTab] = useState<"enquiry" | "ticket">("enquiry");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [enquiryType, setEnquiryType] = useState<"buy" | "sell_valuation" | "refinance" | "car_spa">("buy");
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [message, setMessage] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState(true);

  const company = content.settings.company_profile;
  const waNumber = content.settings.whatsapp_config?.whatsappNumber || "917751899701";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const report = (ok: boolean, text: string) => {
      if (ok) notifyLiveChange();
      setStatusOk(ok);
      setStatusMsg(text);
    };

    try {
      if (tab === "enquiry") {
        const res = await fetch("/api/enquiries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: name,
            phone,
            email,
            enquiryType,
            message,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          report(true, "Enquiry logged! Our Pandara team will call you shortly.");
          setName("");
          setPhone("");
          setEmail("");
          setMessage("");
        } else {
          report(false, data.error || "Please verify your details.");
        }
      } else {
        const res = await fetch("/api/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: name,
            customerPhone: phone,
            customerEmail: email,
            subject: subject || "Customer Support Request",
            priority,
            message,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          report(true, `Support Ticket ${data.ticketCode} created! Our support desk will respond promptly.`);
          setName("");
          setPhone("");
          setEmail("");
          setSubject("");
          setMessage("");
        } else {
          report(false, data.error || "Could not create support ticket.");
        }
      }
    } catch {
      report(false, "Network error. Please check your connection and try again.");
    }
  };

  return (
    <StorefrontShell content={content} showFooter>
      <section className="bg-[#0B2559] text-white py-8 sm:py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl">
            Contact M/S Mahaveer Motors
          </h1>
          <p className="text-xs sm:text-base text-slate-200 mt-1.5">
            Pandara Showroom, Re-Finance Desk, Car Spa &amp; Customer Support Center
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 grid lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Left Details */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xs">
            <h2 className="font-display font-bold text-xl text-[#0B2559]">
              Showroom &amp; Proprietor Details
            </h2>
            <div className="space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#E63918] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#0B2559]">Showroom Address</div>
                  <p>{company?.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#0B2559] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#0B2559]">
                    Proprietor: {company?.proprietorName || "Jilu Prusty"}
                  </div>
                  <p>
                    {formatPhoneDisplay(company?.primaryPhone || "7751899701")} /{" "}
                    {formatPhoneDisplay(company?.secondaryPhone || "8249260969")}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#0B2559] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold text-[#0B2559]">Email</div>
                  <p className="break-all">{company?.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-[#0B2559] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#0B2559]">Working Hours</div>
                  <p>{company?.workingHours}</p>
                </div>
              </div>
            </div>

            <a
              href={buildWhatsAppUrl(
                waNumber,
                "Namaste M/S Mahaveer Motors! I would like to visit your Pandara showroom."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="w-4 h-4" />
              Message on WhatsApp
            </a>
          </div>
        </div>

        {/* Right Enquiry / Support Ticket Tabbed Card */}
        <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl bg-white border border-slate-200 p-4 sm:p-8 shadow-sm">
          <div className="flex gap-2 p-1 rounded-xl bg-slate-100 mb-6">
            <button
              type="button"
              onClick={() => setTab("enquiry")}
              className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition text-center ${
                tab === "enquiry"
                  ? "bg-[#0B2559] text-white"
                  : "text-slate-700"
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Showroom Enquiry</span>
              <span className="hidden sm:inline">Sales / Re-Finance / Car Spa Enquiry</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("ticket")}
              className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition text-center ${
                tab === "ticket"
                  ? "bg-[#E63918] text-white"
                  : "text-slate-700"
              }`}
            >
              <LifeBuoy className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Support Ticket</span>
              <span className="hidden sm:inline">Raise Support Ticket</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name *"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone Number *"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />

              {tab === "enquiry" ? (
                <select
                  aria-label="Enquiry Type"
                  value={enquiryType}
                  onChange={(e) =>
                    setEnquiryType(
                      e.target.value as "buy" | "sell_valuation" | "refinance" | "car_spa"
                    )
                  }
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="buy">Buy a Used Car</option>
                  <option value="sell_valuation">Sell / Exchange My Car</option>
                  <option value="refinance">Car Re-Finance Inquiry</option>
                  <option value="car_spa">Car Spa, Polish & Service</option>
                </select>
              ) : (
                <select
                  aria-label="Ticket Priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as "low" | "medium" | "high" | "urgent")
                  }
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="low">Priority: Low</option>
                  <option value="medium">Priority: Medium</option>
                  <option value="high">Priority: High</option>
                  <option value="urgent">Priority: Urgent</option>
                </select>
              )}
            </div>

            {tab === "ticket" && (
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ticket Subject (e.g. RC Transfer Status / Booking Refund)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            )}

            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                tab === "enquiry"
                  ? "Describe the car model, preferred date, or Car Spa request..."
                  : "Describe your issue in detail so our team can resolve it..."
              }
              className="w-full p-3.5 rounded-xl border border-slate-200 text-sm"
            />

            <button
              type="submit"
              className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm transition"
            >
              {tab === "enquiry" ? "Submit Showroom Enquiry" : "Create Support Ticket"}
            </button>

            {statusMsg && (
              <p
                role={statusOk ? "status" : "alert"}
                className={`text-xs font-semibold rounded-xl p-3 border ${
                  statusOk
                    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                    : "text-red-700 bg-red-50 border-red-200"
                }`}
              >
                {statusMsg}
              </p>
            )}
          </form>
        </div>
      </div>
    </StorefrontShell>
  );
}

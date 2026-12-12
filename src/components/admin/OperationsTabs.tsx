"use client";

import React, { useState } from "react";
import { Building2, Calendar, CreditCard, RotateCcw } from "lucide-react";
import { formatINR } from "@/lib/format";
import { callApi, Notice, NoticeBanner } from "./adminApi";

export interface BookingAdminRow {
  id: number;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  booking_type: string;
  scheduled_date: string;
  token_amount: number;
  status: string;
  dispute_reason: string;
  resolution_notes: string;
  brand?: string;
  model?: string;
}

export interface EnquiryAdminRow {
  id: number;
  customer_name: string;
  phone: string;
  email: string;
  enquiry_type: string;
  status: string;
  assigned_to: string;
  message: string;
  created_at: string;
  brand?: string;
  model?: string;
}

export interface TransactionRow {
  id: number;
  txn_code: string;
  customer_name: string;
  amount: number;
  commission_amount: number;
  txn_type: string;
  payment_method: string;
  status: string;
  refund_reason: string;
  created_at: string;
  brand?: string;
  model?: string;
}

export interface VendorRow {
  id: number;
  company_name: string;
  contact_person: string;
  phone: string;
  city: string;
  kyc_status: string;
  commission_rate: number;
  total_cars_supplied: number;
  total_payout: number;
  pending_payout: number;
  status: string;
}

export function BookingsEnquiriesTab({
  bookings,
  enquiries,
  onRefresh,
}: {
  bookings: BookingAdminRow[];
  enquiries: EnquiryAdminRow[];
  onRefresh: () => void;
}) {
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<Notice>(null);

  const updateBooking = async (id: number, status: string) => {
    const result = await callApi("/api/bookings", "PATCH", {
      id,
      status,
      resolutionNotes: notes[id] || undefined,
    });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the booking." });
    onRefresh();
  };

  const updateEnquiry = async (id: number, status: string) => {
    const result = await callApi("/api/enquiries", "PATCH", { id, status });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the enquiry." });
    onRefresh();
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />
      {/* #7 Order / Booking Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#E63918]" />
          Order &amp; Booking Management (#7)
        </h3>
        <div className="space-y-3">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-extrabold text-[#E63918]">{b.booking_code}</span>{" "}
                  • <strong className="text-[#0B2559]">{b.customer_name}</strong> ({b.customer_phone})
                </div>
                <span className="rounded-full bg-[#0B2559] text-white px-2.5 py-0.5 text-[11px] font-bold uppercase">
                  {b.status}
                </span>
              </div>
              <div className="text-slate-600">
                Type: <strong>{b.booking_type}</strong> • Date: <strong>{b.scheduled_date}</strong>
                {b.brand && ` • Vehicle: ${b.brand} ${b.model}`}
                {b.token_amount > 0 && ` • Token: ${formatINR(b.token_amount)}`}
              </div>
              {b.resolution_notes && (
                <div className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  Resolution Note: {b.resolution_notes}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={notes[b.id] || ""}
                  onChange={(e) => setNotes((p) => ({ ...p, [b.id]: e.target.value }))}
                  placeholder="Manual override / dispute resolution note..."
                  className="flex-1 min-w-[200px] min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white"
                />
                {["confirmed", "inspection", "completed", "disputed", "cancelled"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateBooking(b.id, st)}
                    className={`min-h-[36px] px-3 rounded-lg font-bold capitalize border ${
                      b.status === st
                        ? "bg-[#0B2559] text-white border-[#0B2559]"
                        : "bg-white text-slate-700 border-slate-200"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Customer Enquiries Pipeline */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559]">
          Customer Enquiries &amp; Valuation Leads ({enquiries.length})
        </h3>
        <div className="space-y-2.5">
          {enquiries.map((e) => (
            <div
              key={e.id}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559]">
                  {e.customer_name} • {e.phone} {e.email && `• ${e.email}`}
                </div>
                <p className="text-slate-600 mt-0.5">{e.message}</p>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Type: {e.enquiry_type} {e.brand && `• ${e.brand} ${e.model}`} • {e.created_at}
                </div>
              </div>
              <select
                aria-label="Update enquiry status"
                value={e.status}
                onChange={(ev) => updateEnquiry(e.id, ev.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white font-bold text-[#0B2559]"
              >
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PaymentsTab({
  transactions,
  onRefresh,
}: {
  transactions: TransactionRow[];
  onRefresh: () => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [amount, setAmount] = useState(25000);
  const [commission, setCommission] = useState(1250);
  const [txnType, setTxnType] = useState("booking_token");
  const [method, setMethod] = useState("UPI");
  const [notice, setNotice] = useState<Notice>(null);

  const addTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/transactions", "POST", {
      customerName,
      amount,
      commissionAmount: commission,
      txnType,
      paymentMethod: method,
    });
    if (!result.ok) {
      setNotice({ ok: false, text: result.error || "Could not record the entry." });
      return;
    }
    setNotice({ ok: true, text: "Entry recorded." });
    setCustomerName("");
    onRefresh();
  };

  const refundTxn = async (id: number) => {
    const reason = prompt("Enter refund reason for audit record:");
    // Cancel must really cancel - it used to go ahead and refund with a default reason
    if (reason === null) return;
    const result = await callApi("/api/admin/transactions", "PATCH", {
      id,
      status: "refunded",
      refundReason: reason.trim() || "Customer requested cancellation",
    });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not refund the payment." });
    onRefresh();
  };

  // Online bookings create a *pending* token; staff confirm it once the money has arrived
  const settleTxn = async (id: number, status: "completed" | "failed") => {
    const result = await callApi("/api/admin/transactions", "PATCH", { id, status });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the payment." });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-[#E63918]" />
          Payments, Refunds &amp; Commission Ledger (#3)
        </h3>
        <form onSubmit={addTxn} className="grid sm:grid-cols-6 gap-2.5 text-sm">
          <input
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer Name *"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200"
          />
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            placeholder="Amount ₹"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200"
          />
          <input
            type="number"
            value={commission}
            onChange={(e) => setCommission(Number(e.target.value))}
            placeholder="Commission ₹"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200"
          />
          <select
            value={txnType}
            onChange={(e) => setTxnType(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white"
          >
            <option value="booking_token">Booking Token</option>
            <option value="vehicle_sale">Vehicle Sale</option>
            <option value="refinance_payout">Re-Finance Payout</option>
            <option value="car_spa">Car Spa Invoice</option>
          </select>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            aria-label="Payment method"
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white"
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Card">Card</option>
            <option value="Cheque">Cheque</option>
          </select>
          <button
            type="submit"
            className="min-h-[40px] rounded-xl bg-[#0B2559] text-white text-xs font-bold"
          >
            Record Entry
          </button>
        </form>
        <NoticeBanner notice={notice} />

        <div className="space-y-2.5">
          {transactions.map((t) => (
            <div
              key={t.id}
              className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559]">
                  {t.txn_code} • {t.customer_name} ({t.txn_type.replace("_", " ")})
                </div>
                <div className="text-slate-500">
                  Method: {t.payment_method} • Commission:{" "}
                  <strong className="text-emerald-700">{formatINR(t.commission_amount)}</strong> •{" "}
                  {t.created_at}
                </div>
                {t.refund_reason && (
                  <div className="text-amber-700 font-semibold mt-0.5">
                    Refund Note: {t.refund_reason}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display font-extrabold text-base text-[#0B2559] tabular-nums">
                  {formatINR(t.amount)}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    t.status === "completed"
                      ? "bg-emerald-100 text-emerald-800"
                      : t.status === "refunded" || t.status === "failed"
                        ? "bg-slate-200 text-slate-700"
                        : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {t.status}
                </span>
                {t.status === "pending" && (
                  <>
                    <button
                      type="button"
                      onClick={() => settleTxn(t.id, "completed")}
                      className="min-h-[34px] px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 font-bold"
                    >
                      Confirm Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => settleTxn(t.id, "failed")}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold"
                    >
                      Mark Failed
                    </button>
                  </>
                )}
                {t.status === "completed" && (
                  <button
                    type="button"
                    onClick={() => refundTxn(t.id)}
                    className="min-h-[34px] px-3 rounded-lg border border-red-200 bg-red-50 text-red-700 font-bold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Refund
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function VendorsTab({
  vendors,
  onRefresh,
}: {
  vendors: VendorRow[];
  onRefresh: () => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Bhubaneswar");

  const [notice, setNotice] = useState<Notice>(null);

  const addVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/vendors", "POST", { companyName, contactPerson, phone, city });
    if (!result.ok) {
      setNotice({ ok: false, text: result.error || "Could not onboard the partner." });
      return;
    }
    setNotice({ ok: true, text: "Partner onboarded." });
    setCompanyName("");
    setContactPerson("");
    setPhone("");
    onRefresh();
  };

  const patchVendor = async (id: number, body: Record<string, unknown>) => {
    // paying out is irreversible bookkeeping, so ask before doing it
    if (body.settlePayout && !window.confirm("Mark this vendor's pending payout as paid?")) return;
    const result = await callApi("/api/admin/vendors", "PATCH", { id, ...body });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the partner." });
    onRefresh();
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
      <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
        <Building2 className="w-5 h-5 text-[#0B2559]" />
        Vendor &amp; Sourcing Partner Management (#13)
      </h3>

      <form onSubmit={addVendor} className="grid sm:grid-cols-5 gap-2.5 text-sm">
        <input
          required
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="Partner / Dealer Name *"
          className="min-h-[42px] px-3 rounded-xl border border-slate-200"
        />
        <input
          required
          value={contactPerson}
          onChange={(e) => setContactPerson(e.target.value)}
          placeholder="Contact Person *"
          className="min-h-[42px] px-3 rounded-xl border border-slate-200"
        />
        <input
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone *"
          className="min-h-[42px] px-3 rounded-xl border border-slate-200"
        />
        <input
          required
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="City *"
          className="min-h-[42px] px-3 rounded-xl border border-slate-200"
        />
        <button
          type="submit"
          className="min-h-[42px] rounded-xl bg-[#E63918] text-white text-xs font-bold"
        >
          Onboard Partner
        </button>
      </form>
      <NoticeBanner notice={notice} />

      <div className="space-y-3">
        {vendors.map((v) => (
          <div
            key={v.id}
            className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div>
              <div className="font-bold text-sm text-[#0B2559]">
                {v.company_name} ({v.city})
              </div>
              <div className="text-slate-600">
                Contact: {v.contact_person} • {v.phone} • Cars Supplied: {v.total_cars_supplied} •
                Commission: {v.commission_rate}%
              </div>
              <div className="text-slate-500 mt-0.5 tabular-nums">
                Paid: <strong>{formatINR(v.total_payout)}</strong> • Pending Payout:{" "}
                <strong className="text-[#E63918]">{formatINR(v.pending_payout)}</strong>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  patchVendor(v.id, {
                    kycStatus: v.kyc_status === "verified" ? "pending" : "verified",
                  })
                }
                className={`min-h-[36px] px-3 rounded-lg font-bold ${
                  v.kyc_status === "verified"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                KYC: {v.kyc_status.toUpperCase()}
              </button>
              {v.pending_payout > 0 && (
                <button
                  type="button"
                  onClick={() => patchVendor(v.id, { settlePayout: true })}
                  className="min-h-[36px] px-3 rounded-lg bg-[#0B2559] text-white font-bold"
                >
                  Settle Payout
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

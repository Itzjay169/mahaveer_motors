"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  LifeBuoy,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { SiteContentData } from "@/lib/types";
import { StorefrontShell } from "./StorefrontShell";
import { formatINR } from "@/lib/format";

interface UserSession {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  isVerified: boolean;
}

interface BookingRow {
  id: number;
  booking_code: string;
  brand?: string;
  model?: string;
  booking_type: string;
  scheduled_date: string;
  token_amount: number;
  status: string;
}

interface TicketRow {
  id: number;
  ticket_code: string;
  subject: string;
  priority: string;
  status: string;
  messages_json: string;
}

export function AccountClient({ content }: { content: SiteContentData }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");

  // Auth form fields (always blank initial state — no hardcoded credentials)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [consentDpdp, setConsentDpdp] = useState(false);
  const [consentAnalytics, setConsentAnalytics] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [replyTexts, setReplyTexts] = useState<Record<number, string>>({});

  const loadAccountData = async () => {
    // `loading` already starts as true, so no synchronous setState is needed here
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      setUser(meData.user || null);

      if (meData.user) {
        const [bRes, tRes] = await Promise.all([
          fetch("/api/bookings"),
          fetch("/api/tickets"),
        ]);
        if (bRes.ok) {
          const bData = await bRes.json();
          setBookings(bData.bookings || []);
        }
        if (tRes.ok) {
          const tData = await tRes.json();
          setTickets(tData.tickets || []);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccountData();
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const url = authTab === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload =
      authTab === "login"
        ? { email: email.trim(), password }
        : { name, email: email.trim(), phone, password, consentDpdp, consentAnalytics };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAuthError(data.error || `Authentication failed (HTTP ${res.status}).`);
      return;
    }
    setPassword("");
    await loadAccountData();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/me", { method: "DELETE" });
    setUser(null);
    setBookings([]);
    setTickets([]);
  };

  const handleTicketReply = async (ticketId: number) => {
    const replyText = replyTexts[ticketId]?.trim();
    if (!replyText) return;
    const res = await fetch("/api/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ticketId, replyText }),
    });
    if (res.ok) {
      setReplyTexts((prev) => ({ ...prev, [ticketId]: "" }));
      await loadAccountData();
    }
  };

  return (
    <StorefrontShell content={content}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {loading ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading your account...
          </div>
        ) : !user ? (
          <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-md">
            <h1 className="font-display font-extrabold text-2xl text-[#0B2559]">
              Customer Portal
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Track your test drives, token reservations &amp; support tickets securely.
            </p>

            <div className="flex gap-2 p-1 rounded-xl bg-slate-100 my-5">
              <button
                type="button"
                onClick={() => setAuthTab("login")}
                className={`flex-1 min-h-[42px] rounded-lg text-xs font-bold ${
                  authTab === "login" ? "bg-[#0B2559] text-white" : "text-slate-700"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthTab("register")}
                className={`flex-1 min-h-[42px] rounded-lg text-xs font-bold ${
                  authTab === "register" ? "bg-[#E63918] text-white" : "text-slate-700"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-3">
              {authTab === "register" && (
                <>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Mobile Number *"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                </>
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address *"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 chars) *"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />

              {authTab === "register" && (
                <div className="space-y-2 pt-1 text-xs text-slate-600">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={consentDpdp}
                      onChange={(e) => setConsentDpdp(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I consent to M/S Mahaveer Motors processing my contact &amp; booking
                      data under the DPDP Act 2025{" "}
                      <Link href="/privacy" className="text-[#E63918] underline">
                        Privacy Policy
                      </Link>
                      . *
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAnalytics}
                      onChange={(e) => setConsentAnalytics(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Optional: Receive personalized car offers &amp; price drops.</span>
                  </label>
                </div>
              )}

              {authError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#0B2559] hover:bg-[#06183D] text-white font-bold text-sm transition"
              >
                {authTab === "login" ? "Sign In Securely" : "Register Account"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="rounded-3xl bg-white border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#0B2559] text-white flex items-center justify-center font-display font-bold text-lg">
                  {user.name[0]}
                </div>
                <div>
                  <h1 className="font-display font-extrabold text-xl text-[#0B2559] flex items-center gap-2">
                    {user.name}
                    {user.isVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                        <UserCheck className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    )}
                  </h1>
                  <p className="text-xs text-slate-500 break-all">
                    {user.email} • Role: {user.role}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {user.role !== "customer" && (
                  <Link
                    href="/admin"
                    className="min-h-[42px] px-4 rounded-xl bg-[#E63918] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Open Admin Console
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>

            {/* Own Bookings (Lock #4 scoped to user_id) */}
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#E63918]" />
                My Test Drives &amp; Token Reservations
              </h2>
              {bookings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No bookings yet. Browse cars to book a showroom visit!
                </p>
              ) : (
                <div className="space-y-3">
                  {bookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#E63918]">
                          {b.booking_code} • {b.booking_type.replace("_", " ").toUpperCase()}
                        </div>
                        <div className="font-bold text-sm text-[#0B2559]">
                          {b.brand ? `${b.brand} ${b.model}` : "Showroom Service"}
                        </div>
                        <div className="text-xs text-slate-500">
                          Scheduled: {b.scheduled_date}
                          {b.token_amount > 0 && ` • Token: ${formatINR(b.token_amount)}`}
                        </div>
                      </div>
                      <span className="rounded-full bg-[#0B2559] text-white px-3 py-1 text-xs font-bold capitalize">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Own Support Tickets */}
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#0B2559]" />
                My Support Tickets
              </h2>
              {tickets.length === 0 ? (
                <p className="text-sm text-slate-500">No support tickets found.</p>
              ) : (
                <div className="space-y-4">
                  {tickets.map((t) => {
                    let msgs: Array<{ sender: string; role: string; text: string; at: string }> = [];
                    try {
                      msgs = JSON.parse(t.messages_json || "[]");
                    } catch {
                      msgs = [];
                    }
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-slate-200 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#E63918]">
                              {t.ticket_code}
                            </span>
                            <h3 className="font-bold text-sm text-[#0B2559]">
                              {t.subject}
                            </h3>
                          </div>
                          <span className="rounded-full bg-amber-100 text-[#0B2559] px-3 py-1 text-xs font-bold capitalize">
                            {t.status.replace("_", " ")}
                          </span>
                        </div>
                        <div className="space-y-2 bg-slate-50 rounded-xl p-3">
                          {msgs.map((m, idx) => (
                            <div key={idx} className="text-xs">
                              <span className="font-bold text-[#0B2559]">{m.sender}: </span>
                              <span className="text-slate-700">{m.text}</span>
                              <span className="text-[10px] text-slate-400 ml-2">{m.at}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={replyTexts[t.id] || ""}
                            onChange={(e) =>
                              setReplyTexts((p) => ({ ...p, [t.id]: e.target.value }))
                            }
                            placeholder="Write a reply..."
                            className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleTicketReply(t.id)}
                            className="min-h-[40px] px-4 rounded-xl bg-[#0B2559] text-white text-xs font-bold shrink-0"
                          >
                            Send Reply
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </StorefrontShell>
  );
}

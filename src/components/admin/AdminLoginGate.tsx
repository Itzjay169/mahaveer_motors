"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";

// Same list the server uses for "staff" (see ADMIN_ROLES in lib/auth.ts)
const STAFF_ROLES = ["super_admin", "inventory_manager", "finance_officer", "support_agent"];

export function AdminLoginGate({ onSuccess }: { onSuccess?: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Sign in failed (HTTP ${res.status}).`);
        return;
      }
      // Any non-staff role is turned away here (not only "customer"): a vendor partner used
      // to be let through, the page reloaded, and the login form simply came back with no message.
      if (!STAFF_ROLES.includes(data.user?.role)) {
        setError("This account does not have staff/admin access.");
        return;
      }
      if (onSuccess) onSuccess();
      else window.location.reload();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06183D] flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <img
            src="/images/brand/mm-logo.jpg"
            alt="MM Logo"
            className="w-12 h-12 rounded-full object-cover border border-slate-200"
          />
          <div>
            <h1 className="font-display font-extrabold text-xl text-[#0B2559]">
              M/S Mahaveer Motors
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Enterprise Dealer &amp; Admin Control Center
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Protected by RBAC, bcrypt password hashing, server-side session revocation, and
            rate-limit brute-force lockout.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Staff Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@mahaveermotorspandrabbsr.com"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2559]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2559]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#0B2559] hover:bg-slate-100"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            {loading ? "Verifying Session..." : "Sign In to Admin Panel"}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#0B2559] font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Public Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}

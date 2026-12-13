"use client";

import React, { useState } from "react";
import {
  Bell,
  Download,
  History,
  KeyRound,
  LifeBuoy,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  ToggleLeft,
  Users,
} from "lucide-react";
import { callApi, Notice, NoticeBanner } from "./adminApi";

export function UsersRolesSessionsTab({
  users,
  roles,
  sessions,
  currentJti,
  onRefresh,
}: {
  users: Array<{
    id: number;
    name: string;
    email: string;
    phone: string;
    role: string;
    status: string;
    is_verified: number;
    last_login_at: string | null;
  }>;
  roles: Array<{
    id: number;
    name: string;
    label: string;
    permissions_json: string;
    description: string;
  }>;
  sessions: Array<{
    id: number;
    user_name: string;
    user_email: string;
    user_role: string;
    token_jti: string;
    device_name: string;
    ip_address: string;
    revoked: number;
    last_active_at: string;
  }>;
  currentJti: string;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newRole, setNewRole] = useState("inventory_manager");
  const [notice, setNotice] = useState<Notice>(null);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return (
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.includes(q)
    );
  });

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/users", "POST", {
      name: newName,
      email: newEmail,
      phone: newPhone,
      password: newPass,
      role: newRole,
    });
    if (!result.ok) {
      setNotice({ ok: false, text: result.error || "Could not create the account." });
      return;
    }
    setNotice({ ok: true, text: "Account created." });
    setNewName("");
    setNewEmail("");
    setNewPhone("");
    setNewPass("");
    onRefresh();
  };

  const patchUser = async (id: number, body: Record<string, unknown>) => {
    const result = await callApi("/api/admin/users", "PATCH", { type: "user", id, ...body });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not update the user." });
    onRefresh();
  };

  const revokeSession = async (sessionId: number) => {
    const result = await callApi("/api/admin/sessions", "DELETE", { sessionId });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not sign that device out." });
    onRefresh();
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />
      {/* #1 User Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#E63918]" />
            User Directory &amp; Verification (#1)
          </h3>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user name, email, phone..."
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm w-full sm:w-64"
          />
        </div>

        <form onSubmit={createStaff} className="grid sm:grid-cols-5 gap-2.5 text-sm bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <input
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Staff/User Name *"
            className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white"
          />
          <input
            required
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Email *"
            className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white"
          />
          <input
            required
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="Phone *"
            className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white"
          />
          <input
            required
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder="Password (8+ chars) *"
            className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white"
          />
          <div className="flex gap-1.5">
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="flex-1 min-h-[38px] px-2 rounded-lg border border-slate-200 bg-white text-xs"
            >
              {roles.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-3 rounded-lg bg-[#0B2559] text-white text-xs font-bold"
            >
              Add
            </button>
          </div>
        </form>

        <div className="space-y-2.5">
          {filtered.map((u) => (
            <div
              key={u.id}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559] text-sm">
                  {u.name} {u.is_verified === 1 && "✓"}
                </div>
                <div className="text-slate-600">
                  {u.email} • {u.phone} • Last login: {u.last_login_at || "Never"}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Assign role"
                  value={u.role}
                  onChange={(e) => patchUser(u.id, { role: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-bold"
                >
                  {roles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => patchUser(u.id, { isVerified: u.is_verified !== 1 })}
                  className={`min-h-[36px] px-3 rounded-lg font-bold ${
                    u.is_verified === 1
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-white border border-slate-300 text-slate-700"
                  }`}
                >
                  {u.is_verified === 1 ? "Verified" : "Verify"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchUser(u.id, {
                      status: u.status === "active" ? "blocked" : "active",
                    })
                  }
                  className={`min-h-[36px] px-3 rounded-lg font-bold ${
                    u.status === "active"
                      ? "bg-red-50 text-red-700 border border-red-200"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {u.status === "active" ? "Block" : "Unblock"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* #6 Roles & Permissions */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#0B2559]" />
          RBAC Roles &amp; Permissions Matrix (#6)
        </h3>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {roles.map((r) => {
            let perms: string[] = [];
            try {
              perms = JSON.parse(r.permissions_json);
            } catch {
              perms = [];
            }
            return (
              <div key={r.id} className="rounded-xl border border-slate-200 p-4 bg-slate-50 space-y-2 text-xs">
                <div className="font-bold text-[#0B2559] text-sm">{r.label}</div>
                <p className="text-slate-600">{r.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {perms.map((p) => (
                    <span
                      key={p}
                      className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-[10px] text-[#0B2559]"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* #15 Session & Device Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[#E63918]" />
          Active Sessions &amp; Device Control (#15)
        </h3>
        <div className="space-y-2.5">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-[#0B2559]">
                  {s.user_name} ({s.user_email}) •{" "}
                  <span className="text-[#E63918]">{s.device_name}</span>
                  {s.token_jti === currentJti && " • (This Session)"}
                </div>
                <div className="text-slate-500">
                  IP: {s.ip_address} • Last Active: {s.last_active_at}
                </div>
              </div>
              {s.revoked === 1 ? (
                <span className="rounded-full bg-slate-200 text-slate-600 px-3 py-1 font-bold">
                  Revoked
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => revokeSession(s.id)}
                  className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white font-bold"
                >
                  Force Logout
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SupportModerationTab({
  tickets,
  reviews,
  onRefresh,
}: {
  tickets: Array<{
    id: number;
    ticket_code: string;
    customer_name: string;
    customer_phone: string;
    subject: string;
    priority: string;
    status: string;
    messages_json: string;
  }>;
  reviews: Array<{
    id: number;
    author_name: string;
    rating: number;
    comment: string;
    moderation_status: string;
    flag_reason: string;
    brand?: string;
    model?: string;
  }>;
  onRefresh: () => void;
}) {
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<Notice>(null);

  const updateTicket = async (id: number, status?: string) => {
    const result = await callApi("/api/tickets", "PATCH", {
      id,
      status,
      replyText: replyText[id] || undefined,
    });
    if (!result.ok) {
      // keep the typed reply so it is not lost when sending fails
      setNotice({ ok: false, text: result.error || "Could not update the ticket." });
      return;
    }
    setNotice(null);
    setReplyText((p) => ({ ...p, [id]: "" }));
    onRefresh();
  };

  const moderateReview = async (id: number, moderationStatus: string) => {
    const result = await callApi("/api/reviews", "PATCH", { id, moderationStatus });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not moderate the review." });
    onRefresh();
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />
      {/* #8 Support & Ticket Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-[#0B2559]" />
          Support &amp; Ticket Management (#8)
        </h3>
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-bold text-[#E63918]">{t.ticket_code}</span> •{" "}
                  <strong className="text-[#0B2559]">{t.subject}</strong> ({t.customer_name},{" "}
                  {t.customer_phone})
                </div>
                <span className="rounded-full bg-[#0B2559] text-white px-2.5 py-0.5 font-bold uppercase">
                  {t.priority} • {t.status}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={replyText[t.id] || ""}
                  onChange={(e) => setReplyText((p) => ({ ...p, [t.id]: e.target.value }))}
                  placeholder="Write agent reply..."
                  className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  onClick={() => updateTicket(t.id, "in_progress")}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0B2559] text-white font-bold"
                >
                  Reply &amp; In-Progress
                </button>
                <button
                  type="button"
                  onClick={() => updateTicket(t.id, "resolved")}
                  className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* #14 Content Moderation Tools */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#E63918]" />
          Content Moderation Queue (#14)
        </h3>
        <div className="space-y-2.5">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="max-w-xl">
                <div className="font-bold text-[#0B2559]">
                  {r.author_name} • {r.rating}/5 Stars {r.brand && `• ${r.brand} ${r.model}`}
                </div>
                <p className="text-slate-700 mt-1">{r.comment}</p>
                {r.flag_reason && (
                  <p className="text-red-600 font-semibold mt-0.5">Flag: {r.flag_reason}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 items-center">
                <span className="rounded-full bg-white border border-slate-300 px-2.5 py-0.5 font-bold uppercase">
                  {r.moderation_status}
                </span>
                <button
                  type="button"
                  onClick={() => moderateReview(r.id, "approved")}
                  className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => moderateReview(r.id, "flagged")}
                  className="min-h-[34px] px-3 rounded-lg bg-amber-500 text-white font-bold"
                >
                  Flag
                </button>
                <button
                  type="button"
                  onClick={() => moderateReview(r.id, "removed")}
                  className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white font-bold"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotificationsReportsAuditTab({
  notifications,
  auditLogs,
  onRefresh,
}: {
  notifications: Array<{
    id: number;
    title: string;
    body: string;
    segment: string;
    priority: string;
    sent_by: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: number;
    actor_email: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    ip_address: string;
    created_at: string;
  }>;
  onRefresh: () => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [segment, setSegment] = useState("all");
  const [notice, setNotice] = useState<Notice>(null);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/notifications", "POST", {
      title,
      body,
      segment,
      priority: "promo",
    });
    if (!result.ok) {
      setNotice({ ok: false, text: result.error || "Could not send the notification." });
      return;
    }
    setNotice({ ok: true, text: "Notification sent." });
    setTitle("");
    setBody("");
    onRefresh();
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />
      {/* #4 Notifications Panel */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#E63918]" />
          Broadcast Notifications &amp; Alerts (#4)
        </h3>
        <form onSubmit={sendBroadcast} className="grid sm:grid-cols-4 gap-3 text-sm">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Announcement Headline *"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message body *"
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <div className="flex gap-2">
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="all">All Users</option>
              <option value="customers">Customers</option>
              <option value="vendors">Vendors</option>
              <option value="staff">Staff</option>
            </select>
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-[#0B2559] text-white text-xs font-bold"
            >
              Send
            </button>
          </div>
        </form>
        <div className="grid sm:grid-cols-2 gap-3">
          {notifications.map((n) => (
            <div key={n.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="font-bold text-[#0B2559]">
                {n.title} <span className="text-[#E63918]">({n.segment})</span>
              </div>
              <p className="text-slate-600 mt-1">{n.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* #5 Reports & Exports */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Download className="w-5 h-5 text-emerald-600" />
          Exportable Business Reports (#5)
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { type: "inventory", label: "Car Inventory Ledger" },
            { type: "transactions", label: "Revenue & Commissions" },
            { type: "enquiries", label: "Customer Enquiries" },
            { type: "audit", label: "Security Audit Trail" },
          ].map((r) => (
            <div key={r.type} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
              <div className="font-bold text-sm text-[#0B2559]">{r.label}</div>
              <div className="flex gap-2">
                <a
                  href={`/api/admin/reports?type=${r.type}&format=csv`}
                  className="flex-1 min-h-[38px] rounded-lg bg-[#0B2559] text-white font-bold flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </a>
                <a
                  href={`/api/admin/reports?type=${r.type}&format=json`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-300 bg-white text-[#0B2559] font-bold flex items-center justify-center"
                >
                  JSON
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* #10 Audit Logs & Activity History */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <History className="w-5 h-5 text-[#0B2559]" />
          Audit Logs &amp; Activity History (#10)
        </h3>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-[#E63918]">{log.action}</span>{" "}
                on <strong>{log.entity_type}</strong>#{log.entity_id}
                <div className="text-slate-500">
                  Actor: {log.actor_email} ({log.actor_role}) • IP: {log.ip_address}
                </div>
              </div>
              <span className="text-slate-400 tabular-nums">{log.created_at}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FlagsVersionProfileTab({
  flags,
  versionConfig,
  userEmail,
  onRefresh,
}: {
  flags: Array<{ key: string; label: string; description: string; enabled: number }>;
  versionConfig: {
    current_version: string;
    min_required_version: string;
    force_update: number;
    update_message: string;
    release_notes: string;
  } | null;
  userEmail: string;
  onRefresh: () => void;
}) {
  const [curVer, setCurVer] = useState(versionConfig?.current_version || "2.4.0");
  const [minVer, setMinVer] = useState(versionConfig?.min_required_version || "2.0.0");
  const [forceUpd, setForceUpd] = useState(versionConfig?.force_update === 1);
  const [updMsg, setUpdMsg] = useState(versionConfig?.update_message || "");

  const [currPassword, setCurrPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwFeedback, setPwFeedback] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const toggleFlag = async (key: string, enabled: boolean) => {
    const result = await callApi("/api/admin/flags", "PATCH", { type: "flag", key, enabled });
    setNotice(result.ok ? null : { ok: false, text: result.error || "Could not change this setting." });
    onRefresh();
  };

  const saveVersionPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await callApi("/api/admin/flags", "PATCH", {
      type: "version",
      currentVersion: curVer,
      minRequiredVersion: minVer,
      forceUpdate: forceUpd,
      updateMessage: updMsg,
    });
    setNotice(
      result.ok
        ? { ok: true, text: "Version policy saved." }
        : { ok: false, text: result.error || "Could not save the version policy." }
    );
    onRefresh();
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: currPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      setPwFeedback(res.ok ? data.message : data.error || "Could not change the password.");
      if (res.ok) {
        setCurrPassword("");
        setNewPassword("");
      }
    } catch {
      setPwFeedback("Network error. Please try again.");
    }
  };

  return (
    <div className="space-y-8">
      <NoticeBanner notice={notice} />
      {/* #11 Feature Flags */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <ToggleLeft className="w-5 h-5 text-[#E63918]" />
          Feature Flags &amp; Runtime Configuration (#11)
        </h3>
        <div className="grid md:grid-cols-2 gap-3">
          {flags.map((f) => (
            <div
              key={f.key}
              className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-sm text-[#0B2559]">{f.label}</div>
                <p className="text-xs text-slate-500 mt-0.5">{f.description}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleFlag(f.key, f.enabled !== 1)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold shrink-0 ${
                  f.enabled === 1
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {f.enabled === 1 ? "ON" : "OFF"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* #16 Force-Update & App Version Control */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0B2559]" />
          Force-Update &amp; App Version Control (#16)
        </h3>
        <form onSubmit={saveVersionPolicy} className="grid sm:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">
              Latest App Version
            </label>
            <input
              value={curVer}
              onChange={(e) => setCurVer(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">
              Minimum Required Version (Client is v2.4.0)
            </label>
            <input
              value={minVer}
              onChange={(e) => setMinVer(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-xs font-bold text-[#0B2559] min-h-[42px]">
              <input
                type="checkbox"
                checked={forceUpd}
                onChange={(e) => setForceUpd(e.target.checked)}
              />
              Enforce Mandatory Update Prompt
            </label>
          </div>
          <input
            value={updMsg}
            onChange={(e) => setUpdMsg(e.target.value)}
            placeholder="Update notice message"
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[#E63918] text-white text-xs font-bold"
          >
            Save Version Policy
          </button>
        </form>
      </div>

      {/* Admin Profile & Password */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="font-display font-bold text-lg text-[#0B2559] flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#0B2559]" />
          Admin Profile &amp; Password ({userEmail})
        </h3>
        <form onSubmit={changePassword} className="grid sm:grid-cols-3 gap-3 text-sm">
          <input
            required
            type="password"
            value={currPassword}
            onChange={(e) => setCurrPassword(e.target.value)}
            placeholder="Current Password *"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <input
            required
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (8+ chars) *"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[#0B2559] text-white text-xs font-bold"
          >
            Update Admin Password
          </button>
        </form>
        {pwFeedback && (
          <p className="text-xs font-bold text-[#0B2559]">{pwFeedback}</p>
        )}
      </div>
    </div>
  );
}

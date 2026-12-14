"use client";

import { notifyLiveChange } from "@/lib/live-sync";

/** Result of an admin API call. `error` is the server's message when `ok` is false. */
interface ApiResult {
  ok: boolean;
  error?: string;
}

export type Notice = { ok: boolean; text: string } | null;

/**
 * JSON request helper for the admin screens. Failures (validation errors, 403s, network
 * problems) come back as { ok: false, error } instead of being ignored - the admin tabs used
 * to fire the request, refresh, and look as if everything had worked.
 */
export async function callApi(url: string, method: string, body?: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) {
      notifyLiveChange();
      return { ok: true };
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error || `Request failed (${res.status})` };
  } catch {
    return { ok: false, error: "Network error. Please check your connection and try again." };
  }
}

/** Green/red status line shown under a form after an action. */
export function NoticeBanner({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.ok ? "status" : "alert"}
      className={`text-xs font-semibold rounded-lg px-3 py-2 ${
        notice.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
      }`}
    >
      {notice.text}
    </p>
  );
}

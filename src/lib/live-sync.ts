"use client";

import { useEffect, useRef } from "react";

const CHANNEL_NAME = "mahaveer-live-sync";
const CLIENT_ID = Math.random().toString(36).slice(2);

/**
 * Broadcasts to other open browser tabs (e.g. storefront tabs when /admin edits inventory
 * or CMS settings) so they refresh immediately from the live Postgres database.
 */
export function notifyLiveChange(): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ sourceId: CLIENT_ID, ts: Date.now() });
    channel.close();
  } catch {
    // Ignore environments where BroadcastChannel is restricted.
  }
}

/**
 * Keeps a storefront or admin view synced in real time:
 * - immediately when another tab broadcasts a mutation via BroadcastChannel
 * - when the user focuses or returns to the tab
 * - periodically while the tab is visible
 */
export function useLiveSync(onRefresh: () => void, intervalMs = 15_000): void {
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const trigger = () => {
      onRefreshRef.current();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        trigger();
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<{ sourceId?: string }>) => {
          if (event.data?.sourceId !== CLIENT_ID) {
            trigger();
          }
        };
      } catch {
        channel = null;
      }
    }

    window.addEventListener("focus", trigger);
    document.addEventListener("visibilitychange", handleVisibility);

    const timer =
      intervalMs > 0
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") {
              trigger();
            }
          }, intervalMs)
        : null;

    return () => {
      window.removeEventListener("focus", trigger);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (timer !== null) window.clearInterval(timer);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
    };
  }, [intervalMs]);
}

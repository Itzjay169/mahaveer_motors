"use client";

import { useMemo, useSyncExternalStore } from "react";

// The saved-cars list lives in localStorage ("mm_wishlist": number[]). Components read it
// through useSyncExternalStore so every heart icon, the header counter and the catalog's
// "Saved" filter stay in step - in this tab (custom event) and in other tabs ("storage").
const WISHLIST_KEY = "mm_wishlist";
const WISHLIST_EVENT = "mm-wishlist-change";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(WISHLIST_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(WISHLIST_EVENT, onChange);
  };
}

function getSnapshot(): string {
  try {
    return localStorage.getItem(WISHLIST_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

export function useWishlistIds(): number[] {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === "number") : [];
    } catch {
      return [];
    }
  }, [raw]);
}

/** Adds the car to the saved list, or removes it when it is already saved. */
export function toggleWishlistId(carId: number): void {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(WISHLIST_KEY) ?? "[]");
    const current = Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === "number") : [];
    const next = current.includes(carId) ? current.filter((id) => id !== carId) : [...current, carId];
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(WISHLIST_EVENT));
  } catch {
    // storage blocked (private mode etc.) - saving simply does nothing
  }
}

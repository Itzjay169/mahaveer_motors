"use client";

import React from "react";
import { MessageCircle } from "lucide-react";
import { SiteContentData } from "@/lib/types";
import { buildWhatsAppUrl } from "@/lib/format";

export function FloatingWhatsApp({ content }: { content: SiteContentData | null }) {
  const enabledFlag = content?.featureFlags?.enable_whatsapp_floating !== false;
  const waConfig = content?.settings.whatsapp_config;

  if (!enabledFlag || waConfig?.enabled === false) return null;

  const href = buildWhatsAppUrl(
    waConfig?.whatsappNumber || "917751899701",
    waConfig?.defaultGreeting ||
      "Namaste M/S Mahaveer Motors! I want to enquire about certified pre-owned cars in Bhubaneswar."
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp with M/S Mahaveer Motors"
      className="fixed bottom-5 right-5 z-40 min-h-[52px] px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl flex items-center gap-2.5 font-bold text-sm transition-transform hover:scale-105 border-2 border-white"
    >
      <MessageCircle className="w-5 h-5" />
      <span className="hidden sm:inline">{waConfig?.buttonLabel || "Chat on WhatsApp"}</span>
    </a>
  );
}

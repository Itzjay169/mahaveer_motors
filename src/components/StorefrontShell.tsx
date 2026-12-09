"use client";

import React from "react";
import { SiteContentData } from "@/lib/types";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { FloatingWhatsApp } from "./FloatingWhatsApp";
import { ConsentBanner } from "./ConsentBanner";
import { VersionGuard } from "./VersionGuard";
import { OfferPopup } from "./OfferPopup";

interface StorefrontShellProps {
  content: SiteContentData;
  children: React.ReactNode;
  showOfferPopup?: boolean;
}

export function StorefrontShell({
  content,
  children,
  showOfferPopup = false,
}: StorefrontShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <SiteHeader content={content} />
      <main className="flex-1">{children}</main>
      <SiteFooter content={content} />
      <FloatingWhatsApp content={content} />
      <ConsentBanner enabled={content.featureFlags?.require_dpdp_consent !== false} />
      <VersionGuard versionConfig={content.versionConfig} />
      {showOfferPopup && <OfferPopup content={content} />}
    </div>
  );
}

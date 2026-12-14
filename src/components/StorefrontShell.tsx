"use client";

import React, { useCallback } from "react";
import { useRouter } from "next/navigation";
import { SiteContentData } from "@/lib/types";
import { useLiveSync } from "@/lib/live-sync";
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
  showFooter?: boolean;
}

export function StorefrontShell({
  content,
  children,
  showOfferPopup = false,
  showFooter = false,
}: StorefrontShellProps) {
  const router = useRouter();
  const handleSync = useCallback(() => {
    router.refresh();
  }, [router]);

  useLiveSync(handleSync, 15_000);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <SiteHeader content={content} />
      <main className="flex-1">{children}</main>
      {showFooter && <SiteFooter content={content} />}
      <FloatingWhatsApp content={content} />
      <ConsentBanner enabled={content.featureFlags?.require_dpdp_consent !== false} />
      <VersionGuard versionConfig={content.versionConfig} />
      {showOfferPopup && <OfferPopup content={content} />}
    </div>
  );
}

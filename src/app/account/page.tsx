import React from "react";
import { getPublicSiteContent } from "@/lib/server-content";
import { AccountClient } from "@/components/AccountClient";

export const dynamic = "force-dynamic";

export default function AccountPage() {
  const content = getPublicSiteContent();
  return <AccountClient content={content} />;
}

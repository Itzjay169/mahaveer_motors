import React from "react";
import { getPublicSiteContent } from "@/lib/server-content";
import { ContactClient } from "@/components/ContactClient";

export const dynamic = "force-dynamic";

export default function ContactPage() {
  const content = getPublicSiteContent();
  return <ContactClient content={content} />;
}

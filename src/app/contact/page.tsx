import { getPublicSiteContent } from "@/lib/server-content";
import { ContactClient } from "@/components/ContactClient";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const content = await getPublicSiteContent();
  return <ContactClient content={content} />;
}

import { getPublicSiteContent } from "@/lib/server-content";
import { AccountClient } from "@/components/AccountClient";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const content = await getPublicSiteContent();
  return <AccountClient content={content} />;
}

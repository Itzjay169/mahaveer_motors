import { getPublicCars, getPublicSiteContent } from "@/lib/server-content";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [content, cars] = await Promise.all([getPublicSiteContent(), getPublicCars()]);

  return <HomeClient content={content} cars={cars} />;
}

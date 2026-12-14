import { Suspense } from "react";
import { getPublicCars, getPublicSiteContent } from "@/lib/server-content";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function CarsCatalogPage() {
  const [content, cars] = await Promise.all([getPublicSiteContent(), getPublicCars()]);

  return (
    <Suspense fallback={<div className="p-10 text-center">Loading inventory...</div>}>
      <CatalogClient content={content} initialCars={cars} />
    </Suspense>
  );
}

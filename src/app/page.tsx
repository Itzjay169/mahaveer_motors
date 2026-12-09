import React from "react";
import { getPublicCars, getPublicSiteContent } from "@/lib/server-content";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const content = getPublicSiteContent();
  const cars = getPublicCars();

  return <HomeClient content={content} cars={cars} />;
}

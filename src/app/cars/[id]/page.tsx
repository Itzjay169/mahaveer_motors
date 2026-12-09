import React from "react";
import { notFound } from "next/navigation";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { CarRow, formatCarDto } from "@/app/api/cars/route";
import { getPublicSiteContent } from "@/lib/server-content";
import { CarDetailsClient } from "@/components/CarDetailsClient";

export const dynamic = "force-dynamic";

export default async function CarDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  ensureSeeded();
  const { id } = await params;
  const db = getDb();
  const isNumeric = /^\d+$/.test(id);

  const row = db
    .prepare(
      `SELECT c.*, cat.name AS category_name
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       WHERE ${isNumeric ? "c.id = ?" : "c.slug = ?"}`
    )
    .get(isNumeric ? Number(id) : id) as unknown as CarRow | undefined;

  if (!row || (row.status !== "published" && row.status !== "sold")) {
    notFound();
  }

  const reviews = JSON.parse(
    JSON.stringify(
      db
        .prepare(
          `SELECT id, author_name, rating, comment, created_at
           FROM reviews WHERE car_id = ? AND moderation_status = 'approved' ORDER BY id DESC`
        )
        .all(row.id)
    )
  ) as Array<{
    id: number;
    author_name: string;
    rating: number;
    comment: string;
    created_at: string;
  }>;

  const content = getPublicSiteContent();

  return (
    <CarDetailsClient
      content={content}
      car={formatCarDto(row)}
      reviews={reviews}
    />
  );
}

import { notFound } from "next/navigation";
import { ensureSeeded } from "@/lib/seed";
import { dbAll, dbGet } from "@/lib/db";
import { CarRow, formatCarDto } from "@/lib/cars";
import { getPublicSiteContent } from "@/lib/server-content";
import { CarDetailsClient } from "@/components/CarDetailsClient";

export const dynamic = "force-dynamic";

export default async function CarDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await ensureSeeded();
  const { id } = await params;
  const isNumeric = /^\d+$/.test(id);

  const [row, content] = await Promise.all([
    dbGet<CarRow>(
      `SELECT c.*, cat.name AS category_name
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       WHERE ${isNumeric ? "c.id = ?" : "c.slug = ?"}`,
      [isNumeric ? Number(id) : id]
    ),
    getPublicSiteContent(),
  ]);

  if (!row || (row.status !== "published" && row.status !== "sold")) {
    notFound();
  }

  const reviews = await dbAll<{
    id: number;
    author_name: string;
    rating: number;
    comment: string;
    created_at: string;
  }>(
    `SELECT id, author_name, rating, comment, created_at
     FROM reviews WHERE car_id = ? AND moderation_status = 'approved' ORDER BY id DESC`,
    [row.id]
  );

  return (
    <CarDetailsClient
      content={content}
      car={formatCarDto(row)}
      reviews={reviews}
    />
  );
}

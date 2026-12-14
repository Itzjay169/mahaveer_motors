import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { dbRun, getUploadDir, isPostgresEnabled } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";
import { getClientIp, jsonError, recordAuditLog } from "@/lib/security";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_MAP: Record<"jpg" | "png" | "webp", string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function detectImageExtension(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, {
    staffOnly: true,
    permission: ["cars:write", "banners:manage", "offers:manage", "gallery:manage"],
  });
  if (guard instanceof NextResponse) return guard;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError("Invalid upload request", 400, guard.headers);
  }
  const files = formData.getAll("files");
  if (!files || files.length === 0) {
    return jsonError("No files uploaded", 400, guard.headers);
  }
  if (files.length > 10) {
    return jsonError("Maximum 10 images per upload", 400, guard.headers);
  }

  const accepted: { buffer: Buffer; ext: "jpg" | "png" | "webp" }[] = [];
  for (const entry of files) {
    if (!(entry instanceof File)) {
      return jsonError("Invalid upload field", 400, guard.headers);
    }
    if (entry.size > MAX_BYTES) {
      return jsonError(`File ${entry.name} exceeds 5MB limit`, 400, guard.headers);
    }

    const buffer = Buffer.from(await entry.arrayBuffer());
    const ext = detectImageExtension(buffer);
    if (!ext) {
      return jsonError(
        "Unsupported or invalid image file. Only JPEG, PNG, and WEBP are allowed.",
        400,
        guard.headers
      );
    }
    accepted.push({ buffer, ext });
  }

  const savedUrls: string[] = [];
  const hasBlobToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());

  if (hasBlobToken) {
    for (const { buffer, ext } of accepted) {
      const randomName = `${crypto.randomUUID()}.${ext}`;
      const blob = await put(`uploads/${randomName}`, buffer, {
        access: "public",
        contentType: MIME_MAP[ext],
        cacheControlMaxAge: 60 * 60 * 24 * 365,
      });
      savedUrls.push(blob.url);
    }
  } else if (isPostgresEnabled()) {
    for (const { buffer, ext } of accepted) {
      const randomName = `${crypto.randomUUID()}.${ext}`;
      await dbRun(
        `INSERT INTO uploaded_media (filename, mime_type, data_base64)
         VALUES (?, ?, ?)
         ON CONFLICT(filename) DO UPDATE SET mime_type = excluded.mime_type, data_base64 = excluded.data_base64`,
        [randomName, MIME_MAP[ext], buffer.toString("base64")]
      );
      savedUrls.push(`/api/uploads/${randomName}`);
    }
  } else {
    const uploadDir = getUploadDir();
    fs.mkdirSync(uploadDir, { recursive: true });
    for (const { buffer, ext } of accepted) {
      const randomName = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.join(/*turbopackIgnore: true*/ uploadDir, randomName);
      fs.writeFileSync(targetPath, buffer);
      savedUrls.push(`/api/uploads/${randomName}`);
    }
  }

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "IMAGES_UPLOADED",
    entityType: "media",
    entityId: String(savedUrls.length),
    details: { count: savedUrls.length, backend: hasBlobToken ? "vercel-blob" : isPostgresEnabled() ? "postgres" : "disk" },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ urls: savedUrls }, { status: 201, headers: guard.headers });
}

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getUploadDir } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";
import { getClientIp, jsonError, recordAuditLog } from "@/lib/security";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function detectImageExtension(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf.length < 12) return null;
  // JPEG magic bytes
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  // PNG magic bytes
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
  // WEBP magic bytes ("RIFF....WEBP")
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

// Lock #15: Auth-protected upload, server-side magic-byte & size checks, random UUID filename, stored outside web root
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

  // Validate every file first, then write: a bad 3rd file must not leave the first two
  // orphaned on disk while the admin sees an error.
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

  const uploadDir = getUploadDir();
  fs.mkdirSync(uploadDir, { recursive: true });
  const savedUrls: string[] = [];
  for (const { buffer, ext } of accepted) {
    const randomName = `${crypto.randomUUID()}.${ext}`;
    // The upload folder is chosen at run time (UPLOAD_STORAGE_PATH), so tell Turbopack not to
    // trace the whole project for this path (the same comment is used in lib/db.ts).
    const targetPath = path.join(/*turbopackIgnore: true*/ uploadDir, randomName);
    fs.writeFileSync(targetPath, buffer);
    savedUrls.push(`/api/uploads/${randomName}`);
  }

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "IMAGES_UPLOADED",
    entityType: "media",
    entityId: savedUrls.length,
    details: { count: savedUrls.length },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ urls: savedUrls }, { status: 201, headers: guard.headers });
}

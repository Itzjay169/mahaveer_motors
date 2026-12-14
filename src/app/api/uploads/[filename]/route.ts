import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { dbGet, getUploadDir, isPostgresEnabled } from "@/lib/db";

const SAFE_FILENAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

const MIME_MAP: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  if (isPostgresEnabled()) {
    const media = await dbGet<{ mime_type: string; data_base64: string }>(
      "SELECT mime_type, data_base64 FROM uploaded_media WHERE filename = ?",
      [filename]
    );
    if (media) {
      const bytes = Buffer.from(media.data_base64, "base64");
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          "Content-Type": media.mime_type || "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  const uploadDir = getUploadDir();
  const fullPath = path.resolve(/*turbopackIgnore: true*/ uploadDir, filename);
  if (!fullPath.startsWith(path.resolve(uploadDir))) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const ext = filename.split(".").pop()?.toLowerCase() || "jpg";
  const bytes = fs.readFileSync(fullPath);

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": MIME_MAP[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

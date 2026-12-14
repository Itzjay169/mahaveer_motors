import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { dbAll, dbGet, dbRun } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";
import { getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const flags = await dbAll("SELECT * FROM feature_flags ORDER BY key ASC");
  const versionConfig = await dbGet("SELECT * FROM app_version_config WHERE id = 1");

  return NextResponse.json(
    { flags, versionConfig },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
}

const patchFlagsSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("flag"),
    key: z.string().trim().min(2).max(80),
    enabled: z.boolean(),
  }),
  z.object({
    type: z.literal("version"),
    currentVersion: z.string().trim().regex(/^\d+\.\d+\.\d+$/, "Use SemVer format x.y.z"),
    minRequiredVersion: z.string().trim().regex(/^\d+\.\d+\.\d+$/, "Use SemVer format x.y.z"),
    forceUpdate: z.boolean(),
    updateMessage: z.string().trim().min(4).max(300),
    releaseNotes: z.string().trim().max(500).default(""),
  }),
]);

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "*" });
  if (guard instanceof NextResponse) return guard;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }
  const parsed = patchFlagsSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Validation failed", 400, guard.headers);
  }

  if (parsed.data.type === "flag") {
    await dbRun(
      "UPDATE feature_flags SET enabled = ?, updated_at = datetime('now') WHERE key = ?",
      [parsed.data.enabled ? 1 : 0, parsed.data.key]
    );

    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "FEATURE_FLAG_TOGGLED",
      entityType: "feature_flag",
      entityId: parsed.data.key,
      details: { enabled: parsed.data.enabled },
      ipAddress: getClientIp(req),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true }, { headers: guard.headers });
  }

  const v = parsed.data;
  await dbRun(
    `UPDATE app_version_config SET
      current_version = ?,
      min_required_version = ?,
      force_update = ?,
      update_message = ?,
      release_notes = ?,
      updated_at = datetime('now')
     WHERE id = 1`,
    [
      v.currentVersion,
      v.minRequiredVersion,
      v.forceUpdate ? 1 : 0,
      sanitizePlainText(v.updateMessage),
      sanitizePlainText(v.releaseNotes),
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "APP_VERSION_POLICY_UPDATED",
    entityType: "app_version_config",
    entityId: "1",
    details: {
      currentVersion: v.currentVersion,
      minRequiredVersion: v.minRequiredVersion,
      forceUpdate: v.forceUpdate,
    },
    ipAddress: getClientIp(req),
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true }, { headers: guard.headers });
}

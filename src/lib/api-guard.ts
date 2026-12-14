import { NextRequest, NextResponse } from "next/server";
import { ZodType } from "zod";
import { ensureSeeded } from "./seed";
import {
  AuthSessionUser,
  getSessionFromRequest,
  hasPermission,
  isStaffRole,
} from "./auth";
import { corsHeaders, isAllowedOrigin, jsonError } from "./security";

export interface GuardResult {
  user: AuthSessionUser;
  headers: Record<string, string>;
}

/**
 * `permission` may be a single permission or a list; a list means "any of these".
 * super_admin (and anyone holding "*") always passes.
 */
export async function requireAuth(
  req: NextRequest,
  options?: { staffOnly?: boolean; permission?: string | string[] }
): Promise<GuardResult | NextResponse> {
  await ensureSeeded();
  if (!isAllowedOrigin(req)) {
    return jsonError("Forbidden origin", 403);
  }
  const headers = corsHeaders(req);
  const user = await getSessionFromRequest(req);
  if (!user) {
    return jsonError("Authentication required", 401, headers);
  }
  if (options?.staffOnly && !isStaffRole(user.role)) {
    return jsonError("Staff access required", 403, headers);
  }
  if (options?.permission) {
    const anyOf = Array.isArray(options.permission) ? options.permission : [options.permission];
    if (!anyOf.some((perm) => hasPermission(user, perm))) {
      return jsonError("Insufficient role permissions", 403, headers);
    }
  }
  return { user, headers };
}

export async function parseValidatedBody<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<{ data: T } | { errorResponse: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { errorResponse: jsonError("Invalid JSON request body", 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      errorResponse: jsonError(
        firstIssue?.message || "Input validation failed",
        400
      ),
    };
  }
  return { data: parsed.data };
}

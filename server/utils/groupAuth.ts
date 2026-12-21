import { createHash, timingSafeEqual } from "node:crypto";
import type { H3Event } from "h3";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

function normalizeToken(value: string | undefined | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Extract a bearer token from the Authorization header.
 * Accepts "Bearer <token>" case-insensitively with flexible whitespace.
 */
export function getBearerToken(event: H3Event): string | undefined {
  const header = getHeader(event, "authorization");
  if (!header) return undefined;
  const match = header.match(/^\s*Bearer\s+(.+?)\s*$/i);
  return normalizeToken(match?.[1]);
}

/** Collect group-admin token candidates from accepted sources. */
export function getGroupTokenCandidates(
  event: H3Event,
  options?: { queryToken?: boolean; bodyToken?: string | null },
): string[] {
  const tokens: string[] = [];
  const bearer = getBearerToken(event);
  if (bearer) tokens.push(bearer);

  if (options?.queryToken) {
    const q = getQuery(event).token;
    const token = normalizeToken(typeof q === "string" ? q : Array.isArray(q) ? q[0] : undefined);
    if (token) tokens.push(token);
  }

  const bodyToken = normalizeToken(options?.bodyToken);
  if (bodyToken) tokens.push(bodyToken);

  return [...new Set(tokens)];
}

/** Whether the request carries the group's admin token */
export function isGroupAdmin(
  event: H3Event,
  group: { adminToken: string },
  options?: { queryToken?: boolean; bodyToken?: string | null },
): boolean {
  const candidates = getGroupTokenCandidates(event, options);
  return candidates.some((token) => safeEqual(token, group.adminToken));
}

/** Group admin (token) or the logged-in global admin may manage a group */
export async function canManageGroup(
  event: H3Event,
  group: { adminToken: string },
  options?: { queryToken?: boolean; bodyToken?: string | null },
): Promise<boolean> {
  return isGroupAdmin(event, group, options) || (await isAdminAuthenticated(event));
}

/**
 * Resolve the client IP from X-Forwarded-For and the socket remote address.
 *
 * @param xForwardedFor - raw X-Forwarded-For header value
 * @param remoteAddress - socket remote address (direct peer)
 * @param hops - number of trusted reverse proxies in front of the app.
 *   0: ignore XFF, use remoteAddress.
 *   N>0: take the N-th entry from the RIGHT of XFF (the entry appended by our
 *   own outermost trusted proxy). If there are fewer than N entries, use the
 *   leftmost available. Falls back to remoteAddress, then "unknown".
 */
export function clientIp(
  xForwardedFor: string | undefined,
  remoteAddress: string | undefined,
  hops: number,
): string {
  const fallback = normalizeIp(remoteAddress) || "unknown";

  if (!Number.isFinite(hops) || hops <= 0) return fallback;

  const entries = (xForwardedFor ?? "")
    .split(",")
    .map((part) => normalizeIp(part))
    .filter((part): part is string => part.length > 0);

  if (entries.length === 0) return fallback;

  const fromRight = entries.length - Math.floor(hops);
  const index = Math.max(0, fromRight);
  return entries[index] ?? fallback;
}

function normalizeIp(value: string | undefined): string {
  if (!value) return "";
  let ip = value.trim();
  if (!ip) return "";
  // IPv6-mapped IPv4, e.g. ::ffff:127.0.0.1
  if (ip.startsWith("::ffff:")) ip = ip.slice("::ffff:".length);
  // bracketed IPv6 with optional port, e.g. [::1]:1234
  const bracket = ip.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracket) return bracket[1] ?? "";
  // IPv4 with port
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) return ip.replace(/:\d+$/, "");
  return ip;
}

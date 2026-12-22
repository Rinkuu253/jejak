import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { env } from "../../config/env";

const sameSecret = (given: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(env.webProxySecret);
  return b.length > 0 && a.length === b.length && timingSafeEqual(a, b);
};
const valid = (v?: string) => (v && isIP(v.trim()) ? v.trim() : null);

/**
 * Address the person signs in from, for the login limits; null = unknown.
 * The web app calls the API from its own server, so it passes the address on, proven with WEB_PROXY_SECRET.
 * Direct callers (the PM tool) are identified by x-real-ip, which Vercel sets itself and callers can't override.
 * Without the secret, all web logins would share the web server's address, so then no address is used at all.
 */
export function clientIp(headers: Record<string, string | undefined>): string | null {
  if (!env.webProxySecret) return null;
  if (sameSecret(headers["x-jejak-proxy-secret"] ?? "")) return valid(headers["x-jejak-client-ip"]);
  return process.env.VERCEL ? valid(headers["x-real-ip"]) : null;
}

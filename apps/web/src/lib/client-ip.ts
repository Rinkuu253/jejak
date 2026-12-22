import "server-only";
import { headers } from "next/headers";

/**
 * Headers that tell the API which address the person signs in from, so wrong passwords only block that address.
 * x-real-ip is set by Vercel (and by Coolify's proxy). WEB_PROXY_SECRET proves to the API that this app sent it.
 */
export async function clientIpHeaders(): Promise<Record<string, string>> {
  const secret = process.env.WEB_PROXY_SECRET?.trim();
  if (!secret) return {};
  const ip = (await headers()).get("x-real-ip");
  return { "x-jejak-proxy-secret": secret, ...(ip ? { "x-jejak-client-ip": ip } : {}) };
}

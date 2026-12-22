export const dynamic = "force-dynamic";

/** The build that is live now. Open pages compare it with their own (lib/app-update.ts). Needs no login. */
export function GET() {
  return Response.json({ version: process.env.NEXT_PUBLIC_APP_VERSION }, { headers: { "Cache-Control": "no-store" } });
}

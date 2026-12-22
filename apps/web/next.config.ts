import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Names this build, so an open page can tell that a newer one is live. Kept in process.env because the build runs this
// file in several processes, which must agree on the value.
const version = (process.env.JEJAK_BUILD ??= (process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36)).slice(0, 12));

/**
 * What a page may load. Next.js puts inline scripts and styles in its pages, so those stay allowed. Images may come from any
 * https address because /api/files redirects to the file storage, whose address only the API knows.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  env: { NEXT_PUBLIC_APP_VERSION: version },
  experimental: {
    // The record-event form posts photos / signed documents through a server action.
    serverActions: { bodySizeLimit: "100mb" },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // The camera is for scanning asset QR codes.
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
    },
    // Not on /api: those answer with PDF and Excel files, which the browser shows in its own viewer.
    { source: "/((?!api/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
  ],
};

export default config;

import "server-only";

// Prefixed so they can't collide with other apps sharing the parent domain.
export const SESSION_COOKIE = "asetit_session";
export const UNIT_COOKIE = "asetit_unit";
export const THEME_COOKIE = "asetit_theme";

const DOMAIN = process.env.COOKIE_DOMAIN?.trim() || undefined;

/** Shared attributes for every cookie we set (and for deleting them: the domain must match). */
export const cookieBase = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.COOKIE_SECURE !== "false",
  ...(DOMAIN ? { domain: DOMAIN } : {}),
};

export const cookieClear = (name: string) => ({ name, path: cookieBase.path, ...(DOMAIN ? { domain: DOMAIN } : {}) });

/** `from` in the URL says where to return after a form. Only paths inside the app are accepted. */
export const safeBack = (from: string | null | undefined, fallback: string) =>
  from && /^\/(?![/\\])[^\s\\]*$/.test(from) ? from : fallback;

export const withFrom = (href: string, from: string) => `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(from)}`;

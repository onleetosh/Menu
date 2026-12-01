/** Public origin of the app: APP_BASE_URL / RENDER_EXTERNAL_URL, else the forwarded host behind a proxy, else `fallback`. */
export function appBaseUrlFromHeaders(headers: Headers, fallback?: string): string {
  const configured = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, "");
  if (configured) return configured;
  // Behind a proxy (Vercel, preview tunnels) the request can carry the internal host; prefer the forwarded one.
  const host = headers.get("x-forwarded-host")?.split(",")[0].trim();
  const proto = headers.get("x-forwarded-proto")?.split(",")[0].trim() || "https";
  if (host) return `${proto}://${host}`;
  return fallback ?? `http://${headers.get("host")}`;
}

export function appBaseUrl(req: Request): string {
  return appBaseUrlFromHeaders(req.headers, new URL(req.url).origin);
}

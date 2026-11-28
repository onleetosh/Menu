import type { MenuItem } from "./types";
import { slugify } from "./menu-parse";

export function cleanItems(input: unknown): MenuItem[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: MenuItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const name = String(r.name ?? "").trim().slice(0, 120);
    if (!name) continue;
    const category = String(r.category ?? "").trim().slice(0, 60) || undefined;
    const description = String(r.description ?? "").trim().slice(0, 300) || undefined;
    const tripleseatItemId = String(r.tripleseatItemId ?? "").trim().replace(/\D/g, "").slice(0, 20) || undefined;
    let id = String(r.id ?? "").trim() || slugify(`${category ?? "item"}-${name}`);
    while (seen.has(id)) id = `${id}-${out.length + 1}`;
    seen.add(id);
    out.push({
      id,
      name,
      ...(category ? { category } : {}),
      ...(description ? { description } : {}),
      ...(tripleseatItemId ? { tripleseatItemId } : {}),
    });
  }
  return out;
}

export function appBaseUrl(req: Request): string {
  const configured = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, "");
  if (configured) return configured;
  // Behind a proxy (Vercel, preview tunnels) req.url can carry the internal host; prefer the forwarded one.
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || "https";
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

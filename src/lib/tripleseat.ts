import { kvGet, kvSet } from "./db";
import type { MenuItem } from "../types/menu";

const API = "https://api.tripleseat.com";

export class TripleseatError extends Error {
  constructor(
    message: string,
    public status?: number,
    public body?: string,
  ) {
    super(message);
  }
}

type Token = { accessToken: string; expiresAt: number };
let cached: Token | null = null;

/**
 * OAuth 2.0 token. Uses TRIPLESEAT_ACCESS_TOKEN if set; otherwise the refresh_token
 * grant (Tripleseat rotates refresh tokens, so the newest one is kept in SQLite);
 * otherwise client_credentials.
 */
async function accessToken(): Promise<string> {
  if (process.env.TRIPLESEAT_ACCESS_TOKEN) return process.env.TRIPLESEAT_ACCESS_TOKEN;
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.accessToken;

  const clientId = process.env.TRIPLESEAT_CLIENT_ID;
  const clientSecret = process.env.TRIPLESEAT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new TripleseatError("Tripleseat credentials are not configured");

  const refreshToken = (await kvGet(REFRESH_TOKEN_KEY)) ?? process.env.TRIPLESEAT_REFRESH_TOKEN;
  const params = new URLSearchParams({ client_id: clientId, client_secret: clientSecret });
  if (refreshToken) {
    params.set("grant_type", "refresh_token");
    params.set("refresh_token", refreshToken);
  } else {
    params.set("grant_type", "client_credentials");
  }

  const res = await fetch(`${API}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const text = await res.text();
  if (!res.ok) throw new TripleseatError(`Token request failed (${res.status})`, res.status, text);
  const json = JSON.parse(text) as { access_token: string; expires_in?: number; refresh_token?: string };
  if (json.refresh_token) await kvSet(REFRESH_TOKEN_KEY, json.refresh_token);
  cached = { accessToken: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 7200) * 1000 };
  return cached.accessToken;
}

const REFRESH_TOKEN_KEY = "tripleseat_refresh_token";

/** True once a staff member has connected Tripleseat (or a token is set in the environment). */
export async function tripleseatConnected(): Promise<boolean> {
  return !!(process.env.TRIPLESEAT_ACCESS_TOKEN || process.env.TRIPLESEAT_REFRESH_TOKEN || (await kvGet(REFRESH_TOKEN_KEY)));
}

/** Tripleseat login/consent URL (OAuth authorization code flow). Scopes come from TRIPLESEAT_SCOPES. */
export function tripleseatAuthorizeUrl(redirectUri: string, state: string): string {
  const clientId = process.env.TRIPLESEAT_CLIENT_ID;
  if (!clientId) throw new TripleseatError("TRIPLESEAT_CLIENT_ID is not set");
  const url = new URL("https://login.tripleseat.com/oauth2/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if (process.env.TRIPLESEAT_SCOPES) url.searchParams.set("scope", process.env.TRIPLESEAT_SCOPES);
  return url.toString();
}

/** Exchanges the authorization code from the Tripleseat callback and stores the refresh token. */
export async function exchangeTripleseatCode(code: string, redirectUri: string): Promise<void> {
  const clientId = process.env.TRIPLESEAT_CLIENT_ID;
  const clientSecret = process.env.TRIPLESEAT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new TripleseatError("Tripleseat credentials are not configured");
  const res = await fetch(`${API}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new TripleseatError(`Token exchange failed (${res.status})`, res.status, text);
  const json = JSON.parse(text) as { access_token?: string; expires_in?: number; refresh_token?: string };
  if (!json.refresh_token || !json.access_token) throw new TripleseatError("Tripleseat did not return tokens", 502, text);
  await kvSet(REFRESH_TOKEN_KEY, json.refresh_token);
  cached = { accessToken: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 7200) * 1000 };
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const url = new URL(`${API}${path}`);
  if (process.env.TRIPLESEAT_SITE_ID) url.searchParams.set("site_id", process.env.TRIPLESEAT_SITE_ID);

  const doFetch = async () =>
    fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  let res = await doFetch();
  if (res.status === 401 && !process.env.TRIPLESEAT_ACCESS_TOKEN) {
    cached = null;
    res = await doFetch();
  }
  const text = await res.text();
  if (!res.ok) throw new TripleseatError(`${method} ${path} failed (${res.status})`, res.status, text);
  return (text ? JSON.parse(text) : {}) as T;
}

export function tripleseatConfigured(): boolean {
  if (process.env.TRIPLESEAT_DRY_RUN === "1") return false;
  return !!(process.env.TRIPLESEAT_ACCESS_TOKEN || (process.env.TRIPLESEAT_CLIENT_ID && process.env.TRIPLESEAT_CLIENT_SECRET));
}

export type TripleseatEvent = Record<string, unknown> & { id: number; name?: string };

export async function getEvent(eventId: string): Promise<TripleseatEvent> {
  const json = await request<{ event?: TripleseatEvent } & TripleseatEvent>("GET", `/v1/events/${eventId}.json`);
  return json.event ?? json;
}

const BLOCK_START = "--- Guest menu selections ---";
const BLOCK_END = "--- End guest menu selections ---";

const stripMarkers = (s: string) => s.replaceAll(BLOCK_START, "").replaceAll(BLOCK_END, "");

export function formatMenuBlock(items: MenuItem[], rawNotes?: string): string {
  const notes = rawNotes && stripMarkers(rawNotes);
  const byCat = new Map<string, MenuItem[]>();
  for (const it of items) byCat.set(it.category || "Menu", [...(byCat.get(it.category || "Menu") ?? []), it]);
  const lines = [BLOCK_START, `Submitted via guest menu form on ${new Date().toISOString().slice(0, 10)}`];
  for (const [cat, list] of byCat) {
    lines.push("", `${cat}:`);
    for (const it of list) lines.push(stripMarkers(`- ${it.name}${it.description ? ` (${it.description})` : ""}`));
  }
  if (notes) lines.push("", `Guest notes: ${notes}`);
  lines.push(BLOCK_END);
  return lines.join("\n");
}

/** Replace a previous selections block (if any) so resubmits don't duplicate. */
export function mergeMenuBlock(existing: string, block: string): string {
  const start = existing.indexOf(BLOCK_START);
  const end = existing.indexOf(BLOCK_END);
  if (start !== -1 && end > start) {
    return existing.slice(0, start) + block + existing.slice(end + BLOCK_END.length);
  }
  return existing.trim() ? `${existing.trim()}\n\n${block}` : block;
}

export type ApplyResult = { status: "updated" | "dry_run"; detail: string };

const DEFAULT_MENU_SELECTIONS_PATH = "/v1/events/{eventId}/menu_selections.json";

/**
 * Builds the Menu Selections payload. Endpoint and body shape are unconfirmed until checked against
 * the account's API docs (Settings → API → Documentation); adjust TRIPLESEAT_MENU_SELECTIONS_PATH / this shape then.
 */
export function buildMenuSelectionsPayload(items: MenuItem[], notes?: string) {
  const unmapped = items.filter((it) => !it.tripleseatItemId).map((it) => it.name);
  const note = notes ? `Guest notes: ${notes}` : "";
  return {
    unmapped,
    body: {
      menu_selections: items
        .filter((it) => it.tripleseatItemId)
        .map((it) => ({ menu_item_id: Number(it.tripleseatItemId), quantity: 1, notes: note })),
    },
  };
}

async function applyToMenuSelections(
  eventId: string,
  items: MenuItem[],
  notes?: string,
): Promise<ApplyResult> {
  const path = (process.env.TRIPLESEAT_MENU_SELECTIONS_PATH || DEFAULT_MENU_SELECTIONS_PATH).replace(
    "{eventId}",
    eventId,
  );
  const { unmapped, body } = buildMenuSelectionsPayload(items, notes);
  if (unmapped.length) {
    throw new TripleseatError(`No Tripleseat item ID set for: ${unmapped.join(", ")}`);
  }
  if (process.env.TRIPLESEAT_DRY_RUN === "1") {
    return { status: "dry_run", detail: `POST ${path}\n${JSON.stringify(body, null, 2)}` };
  }
  await request("POST", path, body);
  return {
    status: "updated",
    detail: `Added ${body.menu_selections.length} items to Menu Selections on event ${eventId}`,
  };
}

/**
 * Writes the guest's selections to the event in Tripleseat.
 * TRIPLESEAT_WRITE_MODE=menu_selections adds each item (by Tripleseat item ID) to the event's Menu Selections;
 * otherwise a text block is kept in TRIPLESEAT_MENU_FIELD on the event (PUT /v1/events/:id.json).
 */
export async function applySelectionsToEvent(
  eventId: string,
  items: MenuItem[],
  notes?: string,
): Promise<ApplyResult> {
  const testEventId = process.env.TRIPLESEAT_TEST_EVENT_ID;
  if (testEventId && testEventId !== eventId) {
    throw new TripleseatError(`Refusing to write to event ${eventId}: only test event ${testEventId} is allowed`);
  }
  if (process.env.TRIPLESEAT_WRITE_MODE === "menu_selections") {
    return applyToMenuSelections(eventId, items, notes);
  }

  const field = process.env.TRIPLESEAT_MENU_FIELD || "description";
  const block = formatMenuBlock(items, notes);

  const event = await getEvent(eventId);
  if (!(field in event)) {
    throw new TripleseatError(`Event ${eventId} has no "${field}" field; set TRIPLESEAT_MENU_FIELD`);
  }
  if (process.env.TRIPLESEAT_DRY_RUN === "1") {
    return { status: "dry_run", detail: `PUT /v1/events/${eventId}.json { event: { ${field}: ... } }\n${block}` };
  }

  const current = typeof event[field] === "string" ? (event[field] as string) : "";
  const value = mergeMenuBlock(current, block);
  await request("PUT", `/v1/events/${eventId}.json`, { event: { [field]: value } });

  const after = await getEvent(eventId);
  const saved = typeof after[field] === "string" && (after[field] as string).includes(BLOCK_START);
  if (!saved) {
    throw new TripleseatError(`Tripleseat accepted the update but field "${field}" did not change`);
  }
  return { status: "updated", detail: `Event ${eventId} field "${field}" updated with ${items.length} items` };
}

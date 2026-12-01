import "server-only";
import { kvGet, kvSet } from "../db/index.ts";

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

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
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

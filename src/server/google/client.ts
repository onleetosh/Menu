import "server-only";
export class GoogleFormsError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "GoogleFormsError";
    this.status = status;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function requestGoogle(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store" });
  } catch (err) {
    throw new GoogleFormsError(`${label} request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiError = isRecord(data) && isRecord(data.error) ? data.error.message : undefined;
    const oauthCode = isRecord(data) && typeof data.error === "string" ? data.error : undefined;
    const oauthError = isRecord(data) ? data.error_description : undefined;
    const detail = [
      typeof apiError === "string" ? apiError : undefined,
      oauthCode,
      typeof oauthError === "string" ? oauthError : undefined,
    ]
      .filter(Boolean)
      .join(": ") || response.statusText;
    throw new GoogleFormsError(`${label} failed (${response.status}): ${detail}`);
  }
  if (!isRecord(data)) throw new GoogleFormsError(`${label} returned an invalid response`);
  return data;
}

export async function getAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new GoogleFormsError(
      "Google Forms is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN.",
      503,
    );
  }

  const data = await requestGoogle(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    },
    "Google OAuth token refresh",
  );
  if (typeof data.access_token !== "string") {
    throw new GoogleFormsError("Google OAuth did not return an access token");
  }
  return data.access_token;
}

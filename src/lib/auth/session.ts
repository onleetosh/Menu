// Edge-safe helpers for the shared-PIN team session (no accounts).
export const TEAM_COOKIE = "team_session";

const PLACEHOLDER_SECRETS = new Set(["", "change-me"]);

/** Team sessions only work with a real PIN and a non-placeholder SESSION_SECRET. */
export function teamAuthConfigured(): boolean {
  return !!process.env.TEAM_PIN && !PLACEHOLDER_SECRETS.has(process.env.SESSION_SECRET ?? "");
}

export async function teamToken(): Promise<string> {
  const pin = process.env.TEAM_PIN ?? "";
  const secret = process.env.SESSION_SECRET ?? "";
  const data = new TextEncoder().encode(`${pin}:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isValidTeamToken(token: string | undefined): Promise<boolean> {
  if (!token || !teamAuthConfigured()) return false;
  return token === (await teamToken());
}

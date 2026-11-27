// Edge-safe helpers for the shared-PIN team session (no accounts).
export const TEAM_COOKIE = "team_session";

export async function teamToken(): Promise<string> {
  const pin = process.env.TEAM_PIN ?? "";
  const secret = process.env.SESSION_SECRET ?? "dev-secret";
  const data = new TextEncoder().encode(`${pin}:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isValidTeamToken(token: string | undefined): Promise<boolean> {
  if (!token || !process.env.TEAM_PIN) return false;
  return token === (await teamToken());
}

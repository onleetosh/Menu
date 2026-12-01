import { NextResponse } from "next/server";
import { TEAM_COOKIE, teamAuthConfigured, teamToken } from "@/lib/auth/session";
import { clearLoginAttempt, recordLoginAttempts } from "@/server/db";

const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_GLOBAL_FAILURES = 20;
// Per-client keys come from forwarding headers a caller may spoof, so a global cap bounds total guesses.
const GLOBAL_KEY = "*";

function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export async function POST(req: Request) {
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  if (!teamAuthConfigured()) {
    return NextResponse.json({ error: "Set TEAM_PIN and a random SESSION_SECRET in .env.local" }, { status: 500 });
  }
  // Attempts are counted in the database (shared by all serverless instances) before the PIN is checked,
  // in one atomic statement, so overlapping requests can't share a count.
  const key = clientKey(req);
  const [count, globalCount] = await recordLoginAttempts([key, GLOBAL_KEY], Date.now(), LOCKOUT_MS);
  if (count > MAX_FAILURES || globalCount > MAX_GLOBAL_FAILURES) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (pin !== process.env.TEAM_PIN) {
    return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });
  }
  await clearLoginAttempt(key, GLOBAL_KEY);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(TEAM_COOKIE, await teamToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TEAM_COOKIE);
  return res;
}

import { NextResponse } from "next/server";
import { TEAM_COOKIE, teamAuthConfigured, teamToken } from "@/lib/session";

const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export async function POST(req: Request) {
  const key = clientKey(req);
  const entry = failures.get(key);
  if (entry && entry.count >= MAX_FAILURES && entry.until > Date.now()) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  if (!teamAuthConfigured()) {
    return NextResponse.json({ error: "Set TEAM_PIN and a random SESSION_SECRET in .env.local" }, { status: 500 });
  }
  if (pin !== process.env.TEAM_PIN) {
    const count = entry && entry.until > Date.now() ? entry.count + 1 : 1;
    failures.set(key, { count, until: Date.now() + LOCKOUT_MS });
    return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });
  }
  failures.delete(key);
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

import { NextResponse } from "next/server";
import { TEAM_COOKIE, teamToken } from "@/lib/session";

export async function POST(req: Request) {
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  if (!process.env.TEAM_PIN) {
    return NextResponse.json({ error: "TEAM_PIN is not configured" }, { status: 500 });
  }
  if (pin !== process.env.TEAM_PIN) {
    return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });
  }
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

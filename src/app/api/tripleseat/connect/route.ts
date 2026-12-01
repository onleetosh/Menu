import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { tripleseatAuthorizeUrl } from "@/server/tripleseat";
import { appBaseUrl } from "@/lib/app-base-url";

export const runtime = "nodejs";

/** "Connect Tripleseat": sends staff to Tripleseat to log in and approve access. */
export async function GET(req: Request) {
  const base = appBaseUrl(req);
  const state = randomBytes(16).toString("hex");
  let url: string;
  try {
    url = tripleseatAuthorizeUrl(`${base}/api/tripleseat/callback`, state);
  } catch (err) {
    return NextResponse.redirect(`${base}/team/forms?tripleseat_error=${encodeURIComponent((err as Error).message)}`);
  }
  const res = NextResponse.redirect(url);
  res.cookies.set("tripleseat_oauth_state", state, {
    httpOnly: true,
    secure: base.startsWith("https://"),
    sameSite: "lax",
    path: "/api/tripleseat",
    maxAge: 600,
  });
  return res;
}

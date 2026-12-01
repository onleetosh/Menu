import { NextResponse, type NextRequest } from "next/server";
import { TripleseatError, exchangeTripleseatCode } from "@/server/tripleseat";
import { appBaseUrl } from "@/lib/app-base-url";

export const runtime = "nodejs";

/** Tripleseat redirects here after login with ?code=...; the refresh token is stored in the database. */
export async function GET(req: NextRequest) {
  const base = appBaseUrl(req);
  const params = req.nextUrl.searchParams;
  const fail = (message: string) => {
    const res = NextResponse.redirect(`${base}/team/forms?tripleseat_error=${encodeURIComponent(message)}`);
    res.cookies.delete({ name: "tripleseat_oauth_state", path: "/api/tripleseat" });
    return res;
  };

  if (params.get("error")) return fail(params.get("error_description") || params.get("error")!);
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail("Tripleseat did not return an authorization code");
  if (!state || state !== req.cookies.get("tripleseat_oauth_state")?.value) {
    return fail("Login session expired or did not match; click Connect Tripleseat again");
  }

  try {
    await exchangeTripleseatCode(code, `${base}/api/tripleseat/callback`);
  } catch (err) {
    const e = err as TripleseatError;
    console.error("[tripleseat]", e.message, e.body);
    return fail(e.message);
  }
  const res = NextResponse.redirect(`${base}/team/forms?tripleseat=connected`);
  res.cookies.delete({ name: "tripleseat_oauth_state", path: "/api/tripleseat" });
  return res;
}

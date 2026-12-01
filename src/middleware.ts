import { NextResponse, type NextRequest } from "next/server";
import { TEAM_COOKIE, isValidTeamToken } from "@/lib/auth/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/team/login" || pathname === "/api/team/login") return NextResponse.next();

  if (await isValidTeamToken(req.cookies.get(TEAM_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/team/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/team/:path*", "/api/team/:path*", "/api/tripleseat/connect"],
};

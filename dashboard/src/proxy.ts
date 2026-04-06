import { auth0 } from "./lib/auth0";
import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;

  // Auth routes ALWAYS go through Auth0 middleware — never bypass these.
  // Also clear demo cookie on login/callback so demo data doesn't leak into auth sessions.
  if (url.pathname.startsWith("/auth/")) {
    const response = await auth0.middleware(request);
    if (url.pathname === "/auth/callback" || url.pathname === "/auth/login") {
      response.cookies.set("epistemic-demo", "", {
        path: "/",
        maxAge: 0,
      });
    }
    return response;
  }

  // Demo mode: set cookie on initial ?demo=true visit, then bypass auth
  // for all subsequent requests (API calls, navigations) from that session.
  if (url.searchParams.get("demo") === "true") {
    const response = NextResponse.next();
    response.cookies.set("epistemic-demo", "true", {
      path: "/",
      maxAge: 60 * 60, // 1 hour
      httpOnly: false,
      sameSite: "lax",
    });
    return response;
  }

  // If demo cookie is set, bypass auth for everything (except /auth/* above)
  if (request.cookies.get("epistemic-demo")?.value === "true") {
    return NextResponse.next();
  }

  // Allow static assets
  if (
    url.pathname === "/scan_results.json" ||
    url.pathname.startsWith("/architecture")
  ) {
    return NextResponse.next();
  }

  // For all other routes, use Auth0 middleware
  return await auth0.middleware(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};

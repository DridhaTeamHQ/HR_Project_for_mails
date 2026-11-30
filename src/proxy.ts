import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

// Reachable without signing in. /logout must work even when the session has expired.
const PUBLIC_PATHS = ["/login", "/logout", "/letter/logo.png"];

/** Every page and API route requires a valid session cookie from the login form. */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const loggedIn = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (PUBLIC_PATHS.includes(pathname)) {
    // Only redirect real page loads. The login form submits with POST (a server action);
    // answering that with a redirect breaks it, e.g. when an old login tab is submitted
    // after signing in elsewhere — the action simply signs in again and redirects itself.
    if (pathname === "/login" && loggedIn && request.method === "GET") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (loggedIn) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return Response.json({ ok: false, error: "Your session has expired. Please sign in again." }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname + search);
  // 303 so that a POST (e.g. a server action from an expired page) becomes a GET of the login page
  return NextResponse.redirect(loginUrl, request.method === "GET" ? 307 : 303);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

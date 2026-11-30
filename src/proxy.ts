import { NextResponse, type NextRequest } from "next/server";

/**
 * Simple password gate for the whole portal (pages + API).
 * Set PORTAL_PASSWORD in .env.local to turn it on. Any username works.
 */
export function proxy(request: NextRequest) {
  const password = process.env.PORTAL_PASSWORD;
  if (!password) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const supplied = decoded.slice(decoded.indexOf(":") + 1);
      if (supplied === password) return NextResponse.next();
    } catch {
      // fall through to the challenge
    }
  }

  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="HR Portal", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

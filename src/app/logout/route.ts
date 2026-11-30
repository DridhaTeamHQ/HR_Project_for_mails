import { NextResponse } from "next/server";

import { SESSION_COOKIE } from "@/lib/session";

/** Plain form POST (not a server action) so it works even after the session has expired. */
export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

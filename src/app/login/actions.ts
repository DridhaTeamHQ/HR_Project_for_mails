"use server";

import { cookies } from "next/headers";

import { SESSION_COOKIE, SESSION_MAX_AGE, authConfig, createSessionToken, safeEqual } from "@/lib/session";

export type LoginState = { error?: string; username?: string; redirectTo?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const cfg = authConfig();

  if (!cfg.configured) {
    return { error: "Login is not set up. Add PORTAL_USERNAME and PORTAL_PASSWORD to .env.local and restart.", username };
  }
  if (!username || !password) {
    return { error: "Enter your email and password.", username };
  }

  const ok = safeEqual(username.toLowerCase(), cfg.username.toLowerCase()) && safeEqual(password, cfg.password);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Incorrect email or password.", username };
  }

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(cfg.username), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });

  // The form does a full page load to this URL, so no page cached from before sign-in is reused.
  const next = String(formData.get("next") ?? "/");
  return { redirectTo: next.startsWith("/") && !next.startsWith("//") ? next : "/" };
}

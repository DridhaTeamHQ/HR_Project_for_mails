// Signed session cookie used by the login form and checked in src/proxy.ts.
// Uses Web Crypto so it works both in server actions and in the proxy.

export const SESSION_COOKIE = "hr_portal_session";
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

export function authConfig() {
  const username = process.env.PORTAL_USERNAME?.trim() ?? "";
  const password = process.env.PORTAL_PASSWORD ?? "";
  // A dedicated secret is best; otherwise derive one from the credentials so that
  // changing the password logs everyone out.
  const secret = process.env.SESSION_SECRET || `${username}:${password}:hr-portal`;
  return { username, password, secret, configured: Boolean(username && password) };
}

const encoder = new TextEncoder();

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Compares two strings without leaking where they differ. */
export function safeEqual(a: string, b: string) {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function createSessionToken(username: string) {
  const { secret } = authConfig();
  const expires = Date.now() + SESSION_MAX_AGE * 1000;
  const payload = `${encodeURIComponent(username)}.${expires}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function verifySessionToken(token: string | undefined) {
  if (!token) return false;
  const { secret, configured } = authConfig();
  if (!configured) return false;
  const lastDot = token.lastIndexOf(".");
  if (lastDot === -1) return false;
  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  // payload is "<username>.<expires>"; the username may itself contain dots (emails)
  const expires = Number(payload.slice(payload.lastIndexOf(".") + 1));
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  return safeEqual(signature, await hmac(secret, payload));
}

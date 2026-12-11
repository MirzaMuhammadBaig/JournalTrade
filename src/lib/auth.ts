// Single-user login. Credentials live only in environment variables:
//   AUTH_USERNAME, AUTH_PASSWORD, AUTH_SECRET (a long random string used to sign sessions)
// A session is a signed cookie: "v1.<expiry>.<signature>". The signature covers the
// expiry, username and password, so it cannot be forged without AUTH_SECRET, and
// changing the username or password signs out every device.
// Uses Web Crypto only, so it runs in the proxy and in route handlers alike.

export const SESSION_COOKIE = "tj_session";
export const SESSION_DAYS = 30;
export const SIGNED_OUT_MESSAGE = "Your session has ended. Please sign in again.";

const enc = new TextEncoder();

export function authConfigured(): boolean {
  return Boolean(process.env.AUTH_USERNAME && process.env.AUTH_PASSWORD && process.env.AUTH_SECRET);
}

function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(process.env.AUTH_SECRET!), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

const signedData = (payload: string) => enc.encode(`${payload}|${process.env.AUTH_USERNAME}|${process.env.AUTH_PASSWORD}`);

function toB64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export async function createSessionToken(): Promise<{ token: string; expires: Date }> {
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const payload = `v1.${expires.getTime()}`;
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), signedData(payload));
  return { token: `${payload}.${toB64url(sig)}`, expires };
}

/** True only for an unexpired cookie signed with the current credentials. */
export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token || !authConfigured()) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const sig = fromB64url(parts[2]);
  if (!sig) return false;
  // subtle.verify compares in constant time.
  return crypto.subtle.verify("HMAC", await hmacKey(), sig, signedData(`v1.${parts[1]}`));
}

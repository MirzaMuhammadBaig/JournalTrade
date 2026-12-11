import { createHash, timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authConfigured, createSessionToken } from "@/lib/auth";

/** Constant-time comparison, so response time does not reveal how much of a guess was right. */
const sameText = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// POST /api/auth/login  { username, password }
export async function POST(req: NextRequest) {
  if (!authConfigured()) {
    return Response.json(
      { error: "Login is not set up yet. Add AUTH_USERNAME, AUTH_PASSWORD and AUTH_SECRET to the environment variables." },
      { status: 503 },
    );
  }

  let username = "";
  let password = "";
  try {
    const b = await req.json();
    username = String(b.username ?? "").trim().toLowerCase();
    password = String(b.password ?? "");
  } catch {
    return Response.json({ error: "Expected JSON" }, { status: 400 });
  }

  const userOk = sameText(username, process.env.AUTH_USERNAME!.trim().toLowerCase());
  const passOk = sameText(password, process.env.AUTH_PASSWORD!);
  if (!userOk || !passOk) {
    await sleep(800); // slows down password guessing
    return Response.json({ error: "Wrong username or password." }, { status: 401 });
  }

  const { token, expires } = await createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable by page scripts
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  return res;
}

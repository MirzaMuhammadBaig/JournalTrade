import type { NextRequest } from "next/server";
import { SESSION_COOKIE, SIGNED_OUT_MESSAGE, verifySessionToken } from "./auth";

/**
 * Second line of defence for every data endpoint (the proxy is the first).
 * Returns a 401 response to send back, or null when the request is signed in.
 */
export async function requireAuth(req: NextRequest): Promise<Response | null> {
  if (await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value)) return null;
  return Response.json({ error: SIGNED_OUT_MESSAGE }, { status: 401 });
}

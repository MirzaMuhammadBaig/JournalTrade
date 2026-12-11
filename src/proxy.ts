import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SIGNED_OUT_MESSAGE, verifySessionToken } from "@/lib/auth";

// First line of defence: send signed-out visitors to /login and refuse API calls.
// Every API route also checks the session itself (see lib/require-auth.ts).
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const signedIn = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    return signedIn ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (pathname.startsWith("/api/auth/")) return NextResponse.next();
  if (signedIn) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return Response.json({ error: SIGNED_OUT_MESSAGE }, { status: 401 });
  }
  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except Next's static files and the app icons (needed on the login page and home screen).
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|icon-192\\.png|icon-512\\.png|icon-maskable-512\\.png).*)",
  ],
};

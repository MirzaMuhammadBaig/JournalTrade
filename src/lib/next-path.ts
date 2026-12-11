// Shared by the login page (browser) and anything else that redirects after login.
/** Only allow redirects back into this site after login (no "//evil.com" or absolute URLs). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login") || next.startsWith("/api/")) return "/";
  return next;
}

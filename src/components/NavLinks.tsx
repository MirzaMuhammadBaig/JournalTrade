"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  { href: "/", label: "Journal", short: "Journal" },
  { href: "/data", label: "Data", short: "Data" },
  { href: "/db-status", label: "DB Status", short: "DB" },
] as const;

function LogoutButton() {
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.replace("/login");
  }
  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      aria-label="Log out"
      title="Log out"
      className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-accent-soft hover:text-foreground disabled:opacity-50 sm:h-8 sm:w-8"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M16 17l5-5-5-5" />
        <path d="M21 12H9" />
      </svg>
    </button>
  );
}

function Links({ path }: { path: string | null }) {
  // Nothing to navigate to before signing in.
  if (path === "/login") return null;
  return (
    <nav className="flex items-center gap-1">
      {links.map((l) => {
        const active = path != null && (l.href === "/" ? path === "/" : path.startsWith(l.href));
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium transition-colors sm:px-3 sm:py-1.5 ${
              active ? "bg-accent-soft text-accent" : "text-muted hover:text-foreground"
            }`}
          >
            <span className="max-[480px]:hidden">{l.label}</span>
            <span className="min-[481px]:hidden">{l.short}</span>
          </Link>
        );
      })}
      {path != null && <LogoutButton />}
    </nav>
  );
}

/** Highlights the current page. Render inside <Suspense> since the path is request-time data. */
export function NavLinks() {
  return <Links path={usePathname()} />;
}

/** Same links without a highlight, shown while the current path streams in. */
export function NavLinksFallback() {
  return <Links path={null} />;
}

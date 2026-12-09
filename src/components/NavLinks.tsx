"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Journal", short: "Journal" },
  { href: "/data", label: "Data", short: "Data" },
  { href: "/db-status", label: "DB Status", short: "DB" },
] as const;

function Links({ path }: { path: string | null }) {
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

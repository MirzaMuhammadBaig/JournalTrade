"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Journal", short: "Journal" },
  { href: "/data", label: "Data", short: "Data" },
  { href: "/db-status", label: "DB Status", short: "DB" },
] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex items-center gap-1">
      {links.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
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

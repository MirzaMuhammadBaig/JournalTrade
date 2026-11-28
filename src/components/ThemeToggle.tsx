"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "grey";
const THEMES: Theme[] = ["light", "dark", "grey"];
const STORAGE_KEY = "theme";
const BG: Record<Theme, string> = { light: "#f6f7f9", dark: "#0e1014", grey: "#2b2d31" };

function resolveTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark" || t === "grey") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("themechange", cb);
  window.addEventListener("storage", cb);
  mq.addEventListener("change", cb);
  return () => {
    window.removeEventListener("themechange", cb);
    window.removeEventListener("storage", cb);
    mq.removeEventListener("change", cb);
  };
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(STORAGE_KEY, t);
  } catch {
    /* private mode etc. */
  }
  // Keep the browser chrome colour on phones in step with the page.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", BG[t]));
  window.dispatchEvent(new Event("themechange"));
}

const Icon = ({ t }: { t: Theme }) => {
  const common = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (t === "light")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  if (t === "dark")
    return (
      <svg {...common}>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
    </svg>
  );
};

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, resolveTheme, () => "light" as Theme);

  return (
    <div className="flex overflow-hidden rounded-md border border-border bg-card" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => {
        const active = theme === t;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${t[0].toUpperCase()}${t.slice(1)} theme`}
            onClick={() => applyTheme(t)}
            className={`flex h-8 w-8 items-center justify-center transition-colors sm:h-7 sm:w-8 ${
              active ? "bg-accent-soft text-accent" : "text-muted hover:text-foreground"
            }`}
          >
            <Icon t={t} />
            <span className="sr-only">{t}</span>
          </button>
        );
      })}
    </div>
  );
}

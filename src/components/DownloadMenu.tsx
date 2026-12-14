"use client";

import { useEffect, useRef, useState } from "react";

const FORMATS = [
  { ext: "xlsx", name: "Excel", detail: "Spreadsheet, one row per trade" },
  { ext: "pdf", name: "PDF", detail: "Report, one trade per page" },
  { ext: "docx", name: "Word", detail: "Report you can edit" },
  { ext: "csv", name: "CSV", detail: "Plain table for any app" },
  { ext: "json", name: "JSON", detail: "Raw data for backups" },
] as const;

type Props = {
  /** Builds the download URL for a format, including the current filters. */
  href: (format: string) => string;
  /** How many trades the file will contain, shown in the menu. */
  count: number;
};

/**
 * Downloads the filtered trades in the chosen format.
 * Fetches rather than following a link, so an expired session can send you to
 * the login page instead of silently saving an error as a file.
 */
export function DownloadMenu({ href, count }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function download(ext: string, name: string) {
    setBusy(ext);
    setError(null);
    try {
      const res = await fetch(href(ext));
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
        return;
      }
      if (!res.ok) {
        const message = await res.json().then((j) => j.error).catch(() => res.statusText);
        throw new Error(message || `${name} download failed.`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `trade-journal-${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Give the browser a moment to start saving before the data is released.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="relative" ref={box}>
      <button
        ref={trigger}
        type="button"
        className="btn-ghost"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        disabled={!!busy}
      >
        {busy ? "Preparing…" : "Download"}
        <span aria-hidden="true" className="text-xs text-muted">
          ▾
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Download format"
          className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-lg border border-border bg-card shadow-xl shadow-black/10"
        >
          <p className="border-b border-border px-3 py-2 text-[11px] text-muted">
            {count} {count === 1 ? "trade" : "trades"}, as filtered
          </p>
          {FORMATS.map((f) => (
            <button
              key={f.ext}
              role="menuitem"
              type="button"
              disabled={!!busy}
              onClick={() => download(f.ext, f.name)}
              className="flex w-full items-baseline gap-2 px-3 py-2.5 text-left transition-colors hover:bg-accent-soft disabled:opacity-50"
            >
              <span className="text-sm font-medium">{f.name}</span>
              <span className="text-[11px] uppercase tracking-wide text-muted">.{f.ext}</span>
              <span className="ml-auto max-w-[8.5rem] truncate text-[11px] text-muted">{f.detail}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="absolute right-0 top-full z-30 mt-1 w-64 rounded-md border border-sl/40 bg-card px-3 py-2 text-xs text-sl shadow-lg">
          {error}
        </p>
      )}
    </div>
  );
}

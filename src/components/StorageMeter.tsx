"use client";

import { useEffect, useState } from "react";
import type { DbUsage, StorageInfo } from "@/lib/types";
import { formatBytes } from "@/lib/filters";

function Bar({ name, u, active, threshold }: { name: string; u: DbUsage; active: boolean; threshold?: number }) {
  const pct = u.usedBytes == null ? 0 : Math.min(100, (u.usedBytes / u.limitBytes) * 100);
  const color = pct > 90 ? "bg-sl" : pct > 70 ? "bg-be" : "bg-accent";
  return (
    <div className="flex-1 min-w-[220px]">
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-2 whitespace-nowrap font-medium">
          {name}
          {active && (
            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
              writing here
            </span>
          )}
        </span>
        <span className="ml-auto text-muted">
          {!u.configured
            ? "not configured"
            : u.error
              ? "error"
              : `${formatBytes(u.usedBytes)} / ${formatBytes(u.limitBytes)} · ${u.tradeCount ?? 0} trades`}
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-border">
        <div className={`h-full ${color} transition-all`} style={{ width: `${pct}%` }} />
        {threshold && (
          <div
            className="absolute top-0 h-full w-px bg-foreground/50"
            style={{ left: `${Math.min(100, (threshold / u.limitBytes) * 100)}%` }}
            title="Overflow threshold: new trades go to MongoDB past this point"
          />
        )}
      </div>
      {u.error && <p className="mt-1 truncate text-[11px] text-sl" title={u.error}>{u.error}</p>}
    </div>
  );
}

export function StorageMeter({ compact = false }: { compact?: boolean }) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/storage")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || r.statusText);
        if (alive) setInfo(j);
      })
      .catch((e) => alive && setErr(String(e.message ?? e)));
    return () => {
      alive = false;
    };
  }, []);

  if (err) return <div className="card p-3 text-xs text-sl">Storage: {err}</div>;
  if (!info) return <div className="card p-3 text-xs text-muted">Loading storage…</div>;

  const nothing = !info.neon.configured && !info.mongo.configured;
  return (
    <div className={`card ${compact ? "p-3" : "p-4"}`}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Database storage</h3>
        {nothing && <span className="text-xs text-sl">No database configured. Add DATABASE_URL and MONGODB_URI (see README).</span>}
      </div>
      <div className="flex flex-wrap gap-4">
        <Bar name="Neon (Postgres)" u={info.neon} active={info.activeTarget === "neon"} threshold={info.thresholdBytes} />
        <Bar name="MongoDB" u={info.mongo} active={info.activeTarget === "mongo"} />
      </div>
      {!compact && (
        <p className="mt-2 text-[11px] text-muted">
          New trades are written to Neon until it reaches {formatBytes(info.thresholdBytes)}, then to MongoDB.
          Reads always combine both.
        </p>
      )}
    </div>
  );
}

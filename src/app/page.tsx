"use client";

import { useEffect, useState } from "react";
import { fetchTrades } from "@/lib/client";
import type { Trade } from "@/lib/types";
import { TradeForm } from "@/components/TradeForm";
import { TradeCard } from "@/components/TradeCard";

export default function JournalPage() {
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trade | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchTrades()
      .then((t) => alive && setTrades(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  function onSaved(t: Trade) {
    setTrades((prev) => {
      const list = prev ?? [];
      const i = list.findIndex((x) => x.id === t.id);
      return i >= 0 ? list.map((x) => (x.id === t.id ? t : x)) : [t, ...list];
    });
    setEditing(null);
    setFlash(`Saved to ${t.source === "neon" ? "Neon" : "MongoDB"}.`);
    setTimeout(() => setFlash(null), 2500);
  }

  async function onDelete(t: Trade) {
    if (!confirm(`Delete trade on ${t.tradeDate}? This cannot be undone.`)) return;
    const r = await fetch(`/api/trades/${t.id}?source=${t.source}`, { method: "DELETE" });
    if (r.ok) setTrades((p) => (p ?? []).filter((x) => x.id !== t.id));
    else alert((await r.json()).error ?? "Delete failed");
  }

  const recent = (trades ?? []).slice(0, 10);

  return (
    <div className="mx-auto max-w-4xl">
      <section className="space-y-6">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-semibold tracking-tight">{editing ? "Edit trade" : "New trade"}</h1>
            {flash && <span className="text-xs text-tp">{flash}</span>}
          </div>
          <TradeForm
            key={editing?.id ?? "new"}
            initial={editing ?? undefined}
            onSaved={onSaved}
            onCancel={editing ? () => setEditing(null) : undefined}
          />
        </div>

        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-muted">Recent trades</h2>
            {trades && trades.length > 10 && (
              <a href="/data" className="text-xs text-accent hover:underline">
                See all {trades.length} in Data →
              </a>
            )}
          </div>
          {error && <p className="card p-4 text-sm text-sl">{error}</p>}
          {!error && trades === null && <p className="text-sm text-muted">Loading…</p>}
          {trades && trades.length === 0 && (
            <p className="card p-6 text-center text-sm text-muted">No trades yet. Your first entry goes above.</p>
          )}
          <div className="space-y-3">
            {recent.map((t) => (
              <TradeCard key={t.id} t={t} onEdit={setEditing} onDelete={onDelete} />
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}

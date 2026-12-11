"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { deleteTradeRequest, fetchTrades } from "@/lib/client";
import type { Trade } from "@/lib/types";
import { TradeForm } from "@/components/TradeForm";
import { TradeCard, tradeHref } from "@/components/TradeCard";

export default function JournalPage() {
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trade | null>(null);
  const [flash, setFlash] = useState<{ text: string; warn: boolean } | null>(null);
  const formTop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetchTrades()
      .then((t) => alive && setTrades(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  function startEdit(t: Trade) {
    setEditing(t);
    formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onSaved(t: Trade, warning?: string) {
    setTrades((prev) => {
      const list = prev ?? [];
      const i = list.findIndex((x) => x.id === t.id);
      return i >= 0 ? list.map((x) => (x.id === t.id ? t : x)) : [t, ...list];
    });
    setEditing(null);
    const where = t.source === "neon" ? "Neon" : "MongoDB";
    const text = warning ?? (t.result ? `Saved to ${where}.` : `Saved to ${where}. Add the outcome when the trade closes.`);
    setFlash({ text, warn: !!warning });
    setTimeout(() => setFlash(null), warning ? 8000 : 3000);
  }

  async function onDelete(t: Trade) {
    if (!confirm(`Delete trade on ${t.tradeDate}? Its charts are deleted too. This cannot be undone.`)) return;
    try {
      await deleteTradeRequest(t);
      setTrades((p) => (p ?? []).filter((x) => x.id !== t.id));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  const pending = (trades ?? []).filter((t) => t.result === null);
  const recent = (trades ?? []).slice(0, 10);

  return (
    <div className="mx-auto max-w-4xl">
      <section className="space-y-6">
        <div ref={formTop} className="card scroll-mt-20 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold tracking-tight">
              {editing ? (editing.result ? "Edit trade" : "Add the outcome") : "New trade"}
            </h1>
            {flash && <span className={`text-xs ${flash.warn ? "text-be" : "text-tp"}`}>{flash.text}</span>}
          </div>
          <TradeForm
            key={editing?.id ?? "new"}
            initial={editing ?? undefined}
            onSaved={onSaved}
            onCancel={editing ? () => setEditing(null) : undefined}
          />
        </div>

        {pending.length > 0 && (
          <div className="card border-be/40 p-4">
            <h2 className="text-sm font-semibold">Waiting for their outcome ({pending.length})</h2>
            <p className="mb-3 text-xs text-muted">Saved when you took them. Open one to add the details, result and after-trade rating.</p>
            <div className="flex flex-wrap gap-2">
              {pending.slice(0, 8).map((t) => (
                <Link key={t.id} href={tradeHref(t)} className="btn-ghost text-xs">
                  {t.pair && <span className="font-semibold">{t.pair}</span>}
                  {t.tradeDate}
                  {t.bias && <span>· {t.bias}</span>}
                  {t.conviction && <span className="text-muted">· {t.conviction === "Myself" ? "self" : "market"}</span>}
                  {t.ratingBefore != null && <span className="text-muted">· {t.ratingBefore}/10</span>}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-muted">Recent trades</h2>
            {trades && trades.length > 10 && (
              <Link href="/data" className="text-xs text-accent hover:underline">
                See all {trades.length} in Data →
              </Link>
            )}
          </div>
          {error && <p className="card p-4 text-sm text-sl">{error}</p>}
          {!error && trades === null && <p className="text-sm text-muted">Loading…</p>}
          {trades && trades.length === 0 && (
            <p className="card p-6 text-center text-sm text-muted">No trades yet. Your first entry goes above.</p>
          )}
          <div className="space-y-3">
            {recent.map((t) => (
              <TradeCard key={t.id} t={t} onEdit={startEdit} onDelete={onDelete} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

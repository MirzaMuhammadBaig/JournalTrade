"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import type { Trade } from "@/lib/types";
import { deleteTradeRequest, fetchTrade } from "@/lib/client";
import { TradeDetail } from "@/components/TradeDetail";
import { TradeForm } from "@/components/TradeForm";

export default function TradePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <TradeView />
    </Suspense>
  );
}

function TradeView() {
  const { id } = useParams<{ id: string }>();
  const source = useSearchParams().get("source") === "mongo" ? "mongo" : "neon";
  const router = useRouter();
  const [trade, setTrade] = useState<Trade | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchTrade(id, source)
      .then((t) => alive && setTrade(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [id, source]);

  const back = () => (window.history.length > 1 ? router.back() : router.push("/data"));

  async function onDelete() {
    if (!trade || !confirm(`Delete trade on ${trade.tradeDate}? Its charts are deleted too. This cannot be undone.`)) return;
    try {
      await deleteTradeRequest(trade);
      router.push("/data");
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={back} className="btn-ghost">
          ← Back
        </button>
        <h1 className="text-lg font-semibold tracking-tight">{trade ? `Trade · ${trade.tradeDate}` : "Trade"}</h1>
        {trade && !editing && (
          <div className="ml-auto flex gap-2">
            <button
              className="btn-primary"
              onClick={() => {
                setEditing(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              {trade.result ? "Edit" : "Add outcome"}
            </button>
            <button className="btn-ghost text-sl" onClick={onDelete}>
              Delete
            </button>
          </div>
        )}
      </div>

      {flash && <p className="rounded-md border border-be/40 bg-be/10 px-3 py-2 text-sm text-be">{flash}</p>}
      {error && <p className="card p-4 text-sm text-sl">{error}</p>}
      {!error && !trade && <p className="text-sm text-muted">Loading…</p>}

      {trade && editing && (
        <div className="card p-5">
          <TradeForm
            initial={trade}
            onSaved={(t, warning) => {
              setTrade(t);
              setEditing(false);
              setFlash(warning ?? null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      )}
      {trade && !editing && <TradeDetail t={trade} />}
    </div>
  );
}

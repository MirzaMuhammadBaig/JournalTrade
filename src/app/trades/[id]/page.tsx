"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import type { Trade } from "@/lib/types";
import { deleteTradeRequest, fetchTrade } from "@/lib/client";
import { TradeDetail, formatTradeDate } from "@/components/TradeDetail";
import { TradeForm } from "@/components/TradeForm";
import { ChartViewer } from "@/components/ChartViewer";

export default function TradePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <TradeView />
    </Suspense>
  );
}

function TradeView() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const source = sp.get("source") === "mongo" ? "mongo" : "neon";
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

  // The open chart lives in the URL (?chart=1H). That gives a shareable link to a
  // chart, and the browser / phone back button closes the viewer like any page.
  const charts = trade?.charts ?? [];
  const chartTf = sp.get("chart");
  const viewerIndex = chartTf ? charts.findIndex((c) => c.tf === chartTf) : -1;
  const pushedViewer = useRef(false); // true when we added the history entry, so closing can go back

  useEffect(() => {
    if (!chartTf) pushedViewer.current = false;
  }, [chartTf]);

  const urlWithChart = (tf: string | null) => {
    const params = new URLSearchParams(window.location.search);
    if (tf) params.set("chart", tf);
    else params.delete("chart");
    return `${window.location.pathname}?${params.toString()}`;
  };
  const openChart = (i: number) => {
    window.history.pushState(null, "", urlWithChart(charts[i].tf));
    pushedViewer.current = true;
  };
  const showChart = (i: number) => window.history.replaceState(null, "", urlWithChart(charts[i].tf));
  const closeViewer = () => {
    if (pushedViewer.current) window.history.back();
    else window.history.replaceState(null, "", urlWithChart(null)); // opened from a link: just drop the param
  };

  const back = () => (window.history.length > 1 ? router.back() : router.push("/data"));

  function startEdit() {
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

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
        <h1 className="text-lg font-semibold tracking-tight">{trade ? [trade.pair, formatTradeDate(trade.tradeDate)].filter(Boolean).join(" · ") : "Trade"}</h1>
        {trade && !editing && (
          <div className="ml-auto flex gap-2">
            <button className="btn-primary" onClick={startEdit}>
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
      {trade && !editing && <TradeDetail t={trade} onOpenChart={openChart} onAddOutcome={startEdit} />}

      {trade && viewerIndex >= 0 && !editing && (
        <ChartViewer charts={charts} index={viewerIndex} onIndex={showChart} onClose={closeViewer} />
      )}
    </div>
  );
}

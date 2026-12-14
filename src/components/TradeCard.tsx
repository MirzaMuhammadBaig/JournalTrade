"use client";

import Link from "next/link";
import type { Trade } from "@/lib/types";
import { chartUrl, dayOfWeek } from "@/lib/filters";
import { ChartImg } from "./ChartImg";

const resultClass: Record<NonNullable<Trade["result"]>, string> = {
  TP: "bg-tp/15 text-tp",
  SL: "bg-sl/15 text-sl",
  BE: "bg-be/15 text-be",
};

export const tradeHref = (t: Trade) => `/trades/${t.id}?source=${t.source}`;

/** The row of status chips shared by the card and the full trade view. */
export function TradeChips({ t }: { t: Trade }) {
  const rated = t.ratingBefore != null || t.ratingAfter != null;
  return (
    <>
      <span className="font-mono text-sm">{t.tradeDate}</span>
      <span className="text-xs text-muted">{dayOfWeek(t.tradeDate)}</span>
      {(t.entryTime || t.exitTime) && (
        <span className="font-mono text-xs text-muted">
          {t.entryTime ?? "?"} → {t.exitTime ?? "?"}
        </span>
      )}
      {t.direction && (
        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${t.direction === "Buy" ? "bg-tp/15 text-tp" : "bg-sl/15 text-sl"}`}>
          {t.direction}
        </span>
      )}
      {t.result ? (
        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${resultClass[t.result]}`}>{t.result}</span>
      ) : (
        <span className="rounded border border-dashed border-be px-1.5 py-0.5 text-xs font-medium text-be">Outcome pending</span>
      )}
      {t.liquidity && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">{t.liquidity}</span>}
      {t.conviction && (
        <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted" title="Who convinced you to take the trade">
          {t.conviction === "Myself" ? "Self-convinced" : "Market-convinced"}
        </span>
      )}
      {rated && (
        <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted" title="Rating before → after the trade, out of 10">
          Rating <b className="text-foreground">{t.ratingBefore ?? "–"}</b> → <b className="text-foreground">{t.ratingAfter ?? "–"}</b>
          /10
        </span>
      )}
      {t.aPlus === true && <span className="rounded bg-tp/15 px-1.5 py-0.5 text-xs font-bold text-tp">A+</span>}
      {t.doubt === true && <span className="rounded bg-be/15 px-1.5 py-0.5 text-xs font-semibold text-be">Doubt</span>}
      {t.overtrade === true && <span className="rounded bg-sl/15 px-1.5 py-0.5 text-xs font-semibold text-sl">Overtrade</span>}
      {t.rr != null && <span className="text-xs text-muted">R:R {t.rr}</span>}
      {t.rrReached != null && <span className="text-xs text-muted">reached {t.rrReached}R</span>}
      {t.bias && <span className="text-xs text-muted">· {t.bias}</span>}
    </>
  );
}

function Clamped({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{value}</div>
    </div>
  );
}

/**
 * Compact card for lists. The whole card opens the trade page; tapping a
 * chart thumbnail opens the trade page with that chart already in the viewer.
 * Uses one real link stretched over the card (keyboard, middle-click and
 * "open in new tab" all work), with the buttons layered above it.
 */
export function TradeCard({
  t,
  onEdit,
  onDelete,
}: {
  t: Trade;
  onEdit?: (t: Trade) => void;
  onDelete?: (t: Trade) => void;
}) {
  const href = tradeHref(t);

  return (
    <article className="card group relative p-4 transition-colors hover:border-accent/60 focus-within:border-accent">
      <Link href={href} className="absolute inset-0 z-0 rounded-lg focus:outline-none" aria-label={`Open trade from ${t.tradeDate}`} />

      <header className="mb-3 flex flex-wrap items-center gap-2">
        <TradeChips t={t} />
        <span className="relative z-10 ml-auto flex items-center gap-1">
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted" title="Which database holds this trade">
            {t.source}
          </span>
          {onEdit && (
            <button className="rounded px-2 py-1 text-xs text-accent hover:bg-accent-soft" onClick={() => onEdit(t)}>
              {t.result ? "Edit" : "Add outcome"}
            </button>
          )}
          {onDelete && (
            <button className="rounded px-2 py-1 text-xs text-sl hover:bg-sl/10" onClick={() => onDelete(t)}>
              Delete
            </button>
          )}
        </span>
      </header>

      {t.charts.length > 0 && (
        <div className="relative z-10 mb-3 grid grid-cols-4 gap-2">
          {t.charts.map((c) => (
            <Link
              key={c.id}
              href={`${href}&chart=${encodeURIComponent(c.tf)}`}
              className="relative overflow-hidden rounded-md border border-border bg-background transition-colors hover:border-accent"
              aria-label={`View ${c.tf} chart`}
            >
              <ChartImg src={chartUrl(c.id, "thumb")} alt="" className="aspect-video w-full object-cover" />
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{c.tf}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Clamped label="Confirmation" value={t.confirmation} />
        <Clamped label="What I did wrong" value={t.mistake} />
        <div className="md:col-span-2">
          <Clamped label="Price action after entry" value={t.priceAction} />
        </div>
        <div className="md:col-span-2">
          <Clamped label="Notes" value={t.notes} />
        </div>
      </div>

      <span className="mt-3 inline-block text-xs font-medium text-accent group-hover:underline">Open trade →</span>
    </article>
  );
}

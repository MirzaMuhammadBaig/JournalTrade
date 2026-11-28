"use client";

import type { Trade } from "@/lib/types";
import { dayOfWeek } from "@/lib/filters";

const resultClass: Record<Trade["result"], string> = {
  TP: "bg-tp/15 text-tp",
  SL: "bg-sl/15 text-sl",
  BE: "bg-be/15 text-be",
};

function Field({ label, value }: { label: string; value: string | number | null }) {
  if (value == null || value === "") return null;
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{value}</div>
    </div>
  );
}

export function TradeCard({
  t,
  onEdit,
  onDelete,
}: {
  t: Trade;
  onEdit?: (t: Trade) => void;
  onDelete?: (t: Trade) => void;
}) {
  return (
    <article className="card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm">{t.tradeDate}</span>
        <span className="text-xs text-muted">{dayOfWeek(t.tradeDate)}</span>
        {(t.entryTime || t.exitTime) && (
          <span className="font-mono text-xs text-muted">
            {t.entryTime ?? "?"} → {t.exitTime ?? "?"}
          </span>
        )}
        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${t.direction === "Buy" ? "bg-tp/15 text-tp" : "bg-sl/15 text-sl"}`}>
          {t.direction}
        </span>
        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${resultClass[t.result]}`}>{t.result}</span>
        {t.liquidity && (
          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">{t.liquidity}</span>
        )}
        {t.conviction && (
          <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted" title="Who convinced you to take the trade">
            {t.conviction === "Myself" ? "Self-convinced" : "Market-convinced"}
          </span>
        )}
        {t.rr != null && <span className="text-xs text-muted">R:R {t.rr}</span>}
        {t.rrReached != null && <span className="text-xs text-muted">reached {t.rrReached}R</span>}
        {t.bias && <span className="text-xs text-muted">· {t.bias}</span>}
        <span className="ml-auto flex items-center gap-1">
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted" title="Which database holds this trade">
            {t.source}
          </span>
          {onEdit && (
            <button className="rounded px-2 py-1 text-xs text-accent hover:bg-accent-soft" onClick={() => onEdit(t)}>
              Edit
            </button>
          )}
          {onDelete && (
            <button className="rounded px-2 py-1 text-xs text-sl hover:bg-sl/10" onClick={() => onDelete(t)}>
              Delete
            </button>
          )}
        </span>
      </header>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="SL placement" value={t.slPlacement} />
        <Field label="Confirmation" value={t.confirmation} />
        <div className="md:col-span-2">
          <Field label="Price action after entry" value={t.priceAction} />
        </div>
        <Field label="Sweep / Faah" value={t.sweep} />
        <Field label="Extra confirmation" value={t.extraConfirmation} />
        <Field label="What I did wrong" value={t.mistake} />
        <Field label="Zone" value={t.zone} />
        <div className="md:col-span-2">
          <Field label="Notes" value={t.notes} />
        </div>
      </div>
    </article>
  );
}

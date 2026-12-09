"use client";

import { useState, type ReactNode } from "react";
import type { Trade } from "@/lib/types";
import { chartUrl } from "@/lib/filters";
import { ChartImg } from "./ChartImg";
import { ChartLightbox } from "./ChartLightbox";
import { TradeChips } from "./TradeCard";

function Field({ label, value, wide }: { label: ReactNode; value: string | number | null; wide?: boolean }) {
  if (value == null || value === "") return null;
  return (
    <div className={`min-w-0 ${wide ? "md:col-span-2" : ""}`}>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{value}</div>
    </div>
  );
}

/** A titled card that disappears when none of its fields have content. */
function Block({ title, show, children }: { title: string; show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <section className="card p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

function Rating({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex-1 rounded-lg border border-border px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-0.5 text-2xl font-semibold">
        {value ?? "–"}
        <span className="text-sm font-normal text-muted">/10</span>
      </div>
    </div>
  );
}

const any = (...v: unknown[]) => v.some((x) => x != null && x !== "");

/** The full trade: every field, grouped the same way as the form, with charts full size. */
export function TradeDetail({ t }: { t: Trade }) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const reads = [
    { tf: "4H", s: t.strength4h, v: t.volume4h },
    { tf: "1H", s: t.strength1h, v: t.volume1h },
    { tf: "5m", s: t.strength5m, v: t.volume5m },
  ];

  return (
    <div className="space-y-4">
      <section className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <TradeChips t={t} />
        </div>
        <div className="flex gap-3">
          <Rating label="Before the trade" value={t.ratingBefore} />
          <Rating label="After the trade" value={t.ratingAfter} />
        </div>
      </section>

      {t.charts.length > 0 && (
        <section className="card p-4">
          <h3 className="mb-3 text-sm font-semibold">Charts</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {t.charts.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setLightbox(i)}
                className="group overflow-hidden rounded-lg border border-border bg-background text-left"
                aria-label={`View ${c.tf} chart full screen`}
              >
                <div className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-semibold">{c.tf}</span>
                  <span className="text-muted group-hover:text-accent">Tap to enlarge</span>
                </div>
                <ChartImg src={chartUrl(c.id)} alt={`${c.tf} chart`} width={c.width} height={c.height} className="h-auto w-full" />
              </button>
            ))}
          </div>
        </section>
      )}

      {any(...reads.flatMap((r) => [r.s, r.v])) && (
        <section className="card p-4">
          <h3 className="mb-3 text-sm font-semibold">Market read</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {reads.map((r) => (
              <div key={r.tf} className="space-y-3 rounded-lg border border-border p-3">
                <div className="text-xs font-semibold">{r.tf}</div>
                <Field label="Strength & momentum" value={r.s} />
                <Field label="Volume" value={r.v} />
                {!r.s && !r.v && <p className="text-xs text-muted">Not filled</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <Block title="Setup" show={any(t.slPlacement, t.confirmation, t.extraConfirmation, t.zone)}>
        <Field label="SL placement" value={t.slPlacement} />
        <Field label="Confirmation" value={t.confirmation} />
        <Field label="Extra confirmation" value={t.extraConfirmation} />
        <Field label="Zone" value={t.zone} />
      </Block>

      <Block title="After the trade" show={any(t.priceAction, t.sweep)}>
        <Field label="Price action after entry" value={t.priceAction} wide />
        <Field label="SL/TP sweep / Faah" value={t.sweep} wide />
      </Block>

      <Block title="Discipline check" show={any(t.panicCut, t.missedCut, t.fomoEntry, t.overtrade, t.mistake)}>
        <Field label="Cut in panic to save running profit, without a genuine reason?" value={t.panicCut} wide />
        <Field label="Did not cut by rule or after a genuine reason?" value={t.missedCut} wide />
        <Field label="Early entry, fell prey to FOMO?" value={t.fomoEntry} wide />
        <Field label="Overtrade" value={t.overtrade == null ? null : t.overtrade ? "Yes" : "No"} />
        <Field label="What I did wrong" value={t.mistake} />
      </Block>

      <Block title="Notes" show={any(t.notes)}>
        <Field label="Notes" value={t.notes} wide />
      </Block>

      {lightbox !== null && (
        <ChartLightbox charts={t.charts} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}

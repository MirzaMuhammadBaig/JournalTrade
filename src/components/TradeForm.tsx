"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { TRADE_FIELDS } from "@/lib/fields";
import type { ChartTf, Trade, TradeInput } from "@/lib/types";
import { deleteChartRequest, fetchTrade, uploadChart } from "@/lib/client";
import { GrowTextarea } from "./GrowTextarea";
import { RatingPicker } from "./RatingPicker";
import { ChartSlots, type ChartChange, type ChartChanges } from "./ChartSlots";

type FieldKey = keyof TradeInput;
type FormState = Record<FieldKey, string>; // every input is a string; the API parses types

/** Local-timezone date as YYYY-MM-DD (so an early-morning entry is not dated yesterday). */
function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function emptyForm(): FormState {
  const f = {} as FormState;
  for (const d of TRADE_FIELDS) f[d.key] = "";
  f.rr = "2";
  return f;
}

function formFromTrade(t: Trade): FormState {
  const f = {} as FormState;
  for (const d of TRADE_FIELDS) {
    const v = t[d.key];
    f[d.key] = v == null ? "" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
  }
  return f;
}

const MISTAKE_TAGS = ["RM", "PF", "Bias", "EX"];
const FIB_LEVELS = ["0.382", "0.5", "0.618", "0.705", "0.786", "0.886"];
const COMMON_PAIRS = [
  "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD",
  "EURJPY", "GBPJPY", "EURGBP", "AUDJPY", "XAUUSD", "XAGUSD", "BTCUSD", "ETHUSD", "NAS100", "US30", "SPX500",
];
const MARKET_READ = [
  { tf: "4H", strength: "strength4h", volume: "volume4h" },
  { tf: "1H", strength: "strength1h", volume: "volume1h" },
  { tf: "5m", strength: "strength5m", volume: "volume5m" },
] as const;

type Props = {
  initial?: Trade;
  /** Called with the saved trade (charts included) and an optional warning. */
  onSaved: (t: Trade, warning?: string) => void;
  onCancel?: () => void;
};

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function TradeForm({ initial, onSaved, onCancel }: Props) {
  const [f, setF] = useState<FormState>(initial ? formFromTrade(initial) : emptyForm());
  const [changes, setChanges] = useState<ChartChanges>({});
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (k: FieldKey) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  // Today's date, read on the client only ("" during prerender) so the page stays static.
  const todayStr = useSyncExternalStore(() => () => {}, today, () => "");
  const tradeDate = f.tradeDate || todayStr;

  const revokePreviews = (c: ChartChanges) => {
    for (const ch of Object.values(c)) if (ch?.kind === "add") URL.revokeObjectURL(ch.previewUrl);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.result && !f.direction) {
      setError("Pick Buy or Sell in Trade details before adding the result.");
      return;
    }
    setStatus("Saving…");
    setError(null);
    try {
      const url = initial ? `/api/trades/${initial.id}?source=${initial.source}` : "/api/trades";
      const res = await fetch(url, {
        method: initial ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, tradeDate }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || res.statusText);
      let saved: Trade = j.trade;

      // Apply chart changes once the trade exists, one at a time to keep memory low on phones.
      const ops = Object.entries(changes) as [ChartTf, ChartChange][];
      const failed: string[] = [];
      for (const [i, [tf, ch]] of ops.entries()) {
        setStatus(`Saving charts ${i + 1}/${ops.length}…`);
        try {
          if (ch.kind === "add") await uploadChart(saved.id, tf, ch.img);
          else {
            const ex = initial?.charts.find((c) => c.tf === tf);
            if (ex) await deleteChartRequest(ex.id);
          }
        } catch (err) {
          failed.push(`${tf}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (ops.length) saved = await fetchTrade(saved.id, saved.source).catch(() => saved);

      revokePreviews(changes);
      setChanges({});
      if (!initial) setF({ ...emptyForm(), tradeDate, rr: f.rr, pair: f.pair });
      onSaved(
        saved,
        failed.length ? `Trade saved, but ${failed.length === 1 ? "a chart" : "some charts"} failed (${failed.join("; ")}). Edit the trade to try again.` : undefined,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStatus(null);
    }
  }

  /** Segmented control. `clearable` lets a second tap unset the value. */
  const seg = (k: FieldKey, opts: string[], colors?: Record<string, string>, clearable = true) => (
    <div className="flex overflow-hidden rounded-md border border-border" role="radiogroup">
      {opts.map((o) => (
        <button
          type="button"
          key={o}
          role="radio"
          aria-checked={f[k] === o}
          onClick={() => set(k)(clearable && f[k] === o ? "" : o)}
          className={`min-w-0 flex-1 truncate px-2 py-2.5 text-sm font-medium transition-colors sm:px-3 sm:py-2 ${
            f[k] === o ? (colors?.[o] ?? "bg-accent text-white") : "bg-card text-muted hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );

  const text = (k: FieldKey, label: ReactNode, placeholder?: string, className?: string) => (
    <div className={className}>
      <label className="label">{label}</label>
      <GrowTextarea placeholder={placeholder} value={f[k]} onChange={set(k)} />
    </div>
  );

  const pendingCharts = Object.keys(changes).length;

  return (
    <form onSubmit={submit} className="space-y-5">
      <Section title="Before the trade" hint="When you take the trade, fill these three and tap Add trade. Complete the rest after it closes.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="label">Bias</label>
            <input list="bias-options" className="field" placeholder="Bearish…" value={f.bias} onChange={(e) => set("bias")(e.target.value)} />
            <datalist id="bias-options">
              <option value="Bearish" />
              <option value="Bullish" />
              <option value="Confused" />
            </datalist>
          </div>
          <div>
            <label className="label">Who convinced you to take the trade?</label>
            {seg("conviction", ["Myself", "Market"], { Myself: "bg-be text-white", Market: "bg-accent text-white" })}
          </div>
          <div className="md:col-span-2">
            <RatingPicker label="Rating before the trade" value={f.ratingBefore} onChange={set("ratingBefore")} />
          </div>
        </div>
      </Section>

      <div className="rounded-lg bg-accent-soft px-3 py-2.5 text-xs leading-relaxed text-accent">
        <span className="font-semibold">After the trade.</span> Complete everything below once the trade has closed, then save again.
      </div>

      <Section title="Trade details">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="col-span-2">
            <label className="label">Date</label>
            <input type="date" className="field" required value={tradeDate} onChange={(e) => set("tradeDate")(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="pair">Pair</label>
            <input
              id="pair"
              list="pair-options"
              className="field uppercase placeholder:normal-case"
              placeholder="e.g. EURUSD, XAUUSD"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={f.pair}
              onChange={(e) => set("pair")(e.target.value)}
            />
            <datalist id="pair-options">
              {COMMON_PAIRS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">Direction</label>
            {seg("direction", ["Buy", "Sell"], { Buy: "bg-tp text-white", Sell: "bg-sl text-white" })}
          </div>
          <div>
            <label className="label">Liquidity</label>
            {seg("liquidity", ["Internal", "External"])}
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="fibLevel">Fib level</label>
            <div className="mb-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Common fib levels">
              {FIB_LEVELS.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  aria-pressed={f.fibLevel === lvl}
                  onClick={() => set("fibLevel")(f.fibLevel === lvl ? "" : lvl)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                    f.fibLevel === lvl ? "border-accent bg-accent text-white" : "border-border bg-card text-muted hover:border-accent hover:text-accent"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <input
              id="fibLevel"
              className="field"
              inputMode="decimal"
              placeholder="Tap a level or type, e.g. 0.618-0.786"
              value={f.fibLevel}
              onChange={(e) => set("fibLevel")(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Entry time</label>
            <input type="time" className="field" value={f.entryTime} onChange={(e) => set("entryTime")(e.target.value)} />
          </div>
          <div>
            <label className="label">Exit time</label>
            <input type="time" className="field" value={f.exitTime} onChange={(e) => set("exitTime")(e.target.value)} />
          </div>
          <div>
            <label className="label">Planned R:R</label>
            <input type="number" step="0.1" inputMode="decimal" className="field" placeholder="2" value={f.rr} onChange={(e) => set("rr")(e.target.value)} />
          </div>
          <div>
            <label className="label">RR reached before SL</label>
            <input type="number" step="0.1" inputMode="decimal" className="field" placeholder="—" value={f.rrReached} onChange={(e) => set("rrReached")(e.target.value)} />
          </div>
        </div>
      </Section>

      <Section title="Market read" hint="Strength & momentum and volume on each timeframe.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {MARKET_READ.map((m) => (
            <div key={m.tf} className="space-y-2 rounded-lg border border-border p-3">
              <div className="text-xs font-semibold">{m.tf}</div>
              {text(m.strength, "Strength & momentum", "e.g. Strong bearish impulse, shallow pullbacks")}
              {text(m.volume, "Volume", "e.g. Rising on the drop, drying up on pullbacks")}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Setup">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {text("slPlacement", "SL placement", "e.g. Beyond 0.3 pips")}
          {text("confirmation", "Confirmation", "e.g. 5 min small pullbacks, CHOCH, 15 min candle closing")}
          {text("extraConfirmation", "Extra confirmation taken?", "e.g. 15 min candle close / No")}
          {text("zone", "Zone", "e.g. 1H supply, 15m demand")}
        </div>
      </Section>

      <Section title="Charts" hint="4H, 1H, 15m and 5m screenshots. They open full size when you view the trade.">
        <ChartSlots
          existing={initial?.charts ?? []}
          changes={changes}
          onChange={(tf, ch) =>
            setChanges((c) => {
              const next = { ...c };
              if (ch) next[tf] = ch;
              else delete next[tf];
              return next;
            })
          }
        />
      </Section>

      <Section title="Outcome">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="col-span-2">
            <label className="label">
              Result <span className="font-normal">(needs Buy or Sell above)</span>
            </label>
            {seg("result", ["TP", "SL", "BE"], { TP: "bg-tp text-white", SL: "bg-sl text-white", BE: "bg-be text-white" })}
          </div>
          <div className="col-span-2">
            <RatingPicker label="Rating after the trade" value={f.ratingAfter} onChange={set("ratingAfter")} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {text(
            "priceAction",
            <>
              Price action after entry <span className="font-normal">(did it hit 1:1, come back to BE, direct 1:2, stall in profit…)</span>
            </>,
            "Write as much as you need. The box grows with you.",
            "md:col-span-2",
          )}
          {text("sweep", "SL/TP just swept? Market make Faah?", "e.g. Market swept TP by a few pips then reversed", "md:col-span-2")}
        </div>
      </Section>

      <Section title="Discipline check">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {text(
            "panicCut",
            "Can you not hold your trade and cut in panic to save the running profit instead of cutting for any genuine reason?",
            "Yes / No, and what happened",
            "md:col-span-2",
          )}
          {text(
            "missedCut",
            "Can you not cut your trade according to rule or after seeing any genuine reason to cut?",
            "Yes / No, and what happened",
            "md:col-span-2",
          )}
          {text(
            "fomoEntry",
            "Did you take early entry according to the market and fell prey to FOMO?",
            "Yes / No, and what happened",
            "md:col-span-2",
          )}
          <div>
            <label className="label">Did you do overtrade?</label>
            {seg("overtrade", ["Yes", "No"], { Yes: "bg-sl text-white", No: "bg-tp text-white" })}
          </div>
          <div className="md:col-start-1">
            <label className="label">What I did wrong</label>
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {MISTAKE_TAGS.map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => set("mistake")(f.mistake.includes(t) ? f.mistake : (f.mistake ? f.mistake + ", " : "") + t)}
                  className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted hover:border-accent hover:text-accent"
                >
                  + {t}
                </button>
              ))}
            </div>
            <GrowTextarea placeholder="RM / PF / Bias / EX or anything else" value={f.mistake} onChange={set("mistake")} />
          </div>
          {text("notes", "Notes", "Anything else worth remembering", "md:self-end")}
        </div>
      </Section>

      {error && <p className="rounded-md border border-sl/40 bg-sl/10 px-3 py-2 text-sm text-sl">{error}</p>}

      {/* Sticky on long forms so Save is always one tap away on a phone. */}
      <div
        className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-col-reverse gap-2 rounded-b-lg border-t border-border bg-card/95 px-5 pt-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        {pendingCharts > 0 && !status && (
          <span className="text-xs text-muted sm:mr-auto">
            {pendingCharts} chart change{pendingCharts > 1 ? "s" : ""} will be saved
          </span>
        )}
        {status && <span className="text-xs text-muted sm:mr-auto">{status}</span>}
        {onCancel && (
          <button
            type="button"
            className="btn-ghost w-full sm:w-auto"
            onClick={() => {
              revokePreviews(changes);
              onCancel();
            }}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary w-full py-3 sm:w-auto sm:py-2" disabled={!!status}>
          {status ? "Saving…" : initial ? "Save changes" : "Add trade"}
        </button>
      </div>
    </form>
  );
}

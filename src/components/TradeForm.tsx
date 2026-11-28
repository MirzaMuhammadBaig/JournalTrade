"use client";

import { useState, useSyncExternalStore } from "react";
import type { Trade, TradeInput } from "@/lib/types";
import { GrowTextarea } from "./GrowTextarea";

type FormState = {
  tradeDate: string;
  entryTime: string;
  exitTime: string;
  direction: "Buy" | "Sell";
  result: "TP" | "SL" | "BE";
  liquidity: "" | "Internal" | "External";
  conviction: "" | "Myself" | "Market";
  rr: string;
  rrReached: string;
  bias: string;
  slPlacement: string;
  confirmation: string;
  priceAction: string;
  sweep: string;
  extraConfirmation: string;
  mistake: string;
  zone: string;
  notes: string;
};

/** Local-timezone date as YYYY-MM-DD (so an early-morning entry is not dated yesterday). */
function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyForm(): FormState {
  return {
    tradeDate: "",
    entryTime: "",
    exitTime: "",
    direction: "Sell",
    result: "TP",
    liquidity: "",
    conviction: "",
    rr: "2",
    rrReached: "",
    bias: "",
    slPlacement: "",
    confirmation: "",
    priceAction: "",
    sweep: "",
    extraConfirmation: "",
    mistake: "",
    zone: "",
    notes: "",
  };
}

export function formFromTrade(t: Trade): FormState {
  return {
    tradeDate: t.tradeDate,
    entryTime: t.entryTime ?? "",
    exitTime: t.exitTime ?? "",
    direction: t.direction,
    result: t.result,
    liquidity: t.liquidity ?? "",
    conviction: t.conviction ?? "",
    rr: t.rr == null ? "" : String(t.rr),
    rrReached: t.rrReached == null ? "" : String(t.rrReached),
    bias: t.bias ?? "",
    slPlacement: t.slPlacement ?? "",
    confirmation: t.confirmation ?? "",
    priceAction: t.priceAction ?? "",
    sweep: t.sweep ?? "",
    extraConfirmation: t.extraConfirmation ?? "",
    mistake: t.mistake ?? "",
    zone: t.zone ?? "",
    notes: t.notes ?? "",
  };
}

function toInput(f: FormState): TradeInput {
  const n = (s: string) => (s.trim() === "" ? null : Number(s));
  const s = (v: string) => (v.trim() === "" ? null : v);
  return {
    tradeDate: f.tradeDate,
    entryTime: s(f.entryTime),
    exitTime: s(f.exitTime),
    direction: f.direction,
    result: f.result,
    liquidity: f.liquidity === "" ? null : f.liquidity,
    conviction: f.conviction === "" ? null : f.conviction,
    rr: n(f.rr),
    rrReached: n(f.rrReached),
    bias: s(f.bias),
    slPlacement: s(f.slPlacement),
    confirmation: s(f.confirmation),
    priceAction: s(f.priceAction),
    sweep: s(f.sweep),
    extraConfirmation: s(f.extraConfirmation),
    mistake: s(f.mistake),
    zone: s(f.zone),
    notes: s(f.notes),
  };
}

const MISTAKE_TAGS = ["RM", "PF", "Bias", "EX"];

type Props = {
  initial?: Trade;
  onSaved: (t: Trade) => void;
  onCancel?: () => void;
};

export function TradeForm({ initial, onSaved, onCancel }: Props) {
  const [f, setF] = useState<FormState>(initial ? formFromTrade(initial) : emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K) => (v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));

  // Today's date, read on the client only ("" during prerender) so the page stays static.
  const todayStr = useSyncExternalStore(() => () => {}, today, () => "");
  const tradeDate = f.tradeDate || todayStr;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = initial ? `/api/trades/${initial.id}?source=${initial.source}` : "/api/trades";
      const res = await fetch(url, {
        method: initial ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toInput({ ...f, tradeDate })),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || res.statusText);
      onSaved(j.trade);
      if (!initial) setF({ ...emptyForm(), tradeDate, direction: f.direction, rr: f.rr });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const seg = (opts: string[], value: string, onPick: (v: string) => void, colors?: Record<string, string>) => (
    <div className="flex overflow-hidden rounded-md border border-border">
      {opts.map((o) => (
        <button
          type="button"
          key={o}
          onClick={() => onPick(o)}
          className={`min-w-0 flex-1 truncate px-2 py-2.5 text-sm font-medium transition-colors sm:px-3 sm:py-2 ${
            value === o ? (colors?.[o] ?? "bg-accent text-white") : "bg-card text-muted hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-5">
      {/* Row 1: when + what */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="col-span-2 md:col-span-2">
          <label className="label">Date</label>
          <input type="date" className="field" required value={tradeDate} onChange={(e) => set("tradeDate")(e.target.value)} />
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
          <label className="label">R:R</label>
          <input type="number" step="0.1" className="field" placeholder="2" value={f.rr} onChange={(e) => set("rr")(e.target.value)} />
        </div>
        <div>
          <label className="label">RR reached before SL</label>
          <input type="number" step="0.1" className="field" placeholder="—" value={f.rrReached} onChange={(e) => set("rrReached")(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div>
          <label className="label">Direction</label>
          {seg(["Buy", "Sell"], f.direction, (v) => set("direction")(v as FormState["direction"]), {
            Buy: "bg-tp text-white",
            Sell: "bg-sl text-white",
          })}
        </div>
        <div>
          <label className="label">Liquidity</label>
          {seg(
            ["Internal", "External"],
            f.liquidity,
            // Click the selected one again to clear it.
            (v) => set("liquidity")(f.liquidity === v ? "" : (v as FormState["liquidity"])),
          )}
        </div>
        <div>
          <label className="label">Result</label>
          {seg(["TP", "SL", "BE"], f.result, (v) => set("result")(v as FormState["result"]), {
            TP: "bg-tp text-white",
            SL: "bg-sl text-white",
            BE: "bg-be text-white",
          })}
        </div>
        <div>
          <label className="label">Bias</label>
          <input list="bias-options" className="field" placeholder="Bearish…" value={f.bias} onChange={(e) => set("bias")(e.target.value)} />
          <datalist id="bias-options">
            <option value="Bearish" />
            <option value="Bullish" />
            <option value="Confused" />
          </datalist>
        </div>
        <div className="col-span-2">
          <label className="label">
            Who convinced you to take the trade?
            <span className="ml-1 font-normal">(tap again to clear)</span>
          </label>
          {seg(
            ["Myself", "Market"],
            f.conviction,
            (v) => set("conviction")(f.conviction === v ? "" : (v as FormState["conviction"])),
            { Myself: "bg-be text-white", Market: "bg-accent text-white" },
          )}
        </div>
      </div>

      {/* Row 2: free text, all auto-growing */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="label">SL placement</label>
          <GrowTextarea placeholder="e.g. Beyond 0.3 pips" value={f.slPlacement} onChange={set("slPlacement")} />
        </div>
        <div>
          <label className="label">Confirmation</label>
          <GrowTextarea placeholder="e.g. 5 min small pullbacks, CHOCH, 15 min candle closing" value={f.confirmation} onChange={set("confirmation")} />
        </div>
        <div className="md:col-span-2">
          <label className="label">
            Price action after entry
            <span className="ml-1 font-normal">(did it hit 1:1, come back to BE, direct 1:2, stall in profit…)</span>
          </label>
          <GrowTextarea placeholder="Write as much as you need. The box grows with you." value={f.priceAction} onChange={set("priceAction")} />
        </div>
        <div>
          <label className="label">SL/TP just swept? Market make Faah?</label>
          <GrowTextarea placeholder="e.g. Market swept TP by a few pips then reversed" value={f.sweep} onChange={set("sweep")} />
        </div>
        <div>
          <label className="label">Extra confirmation taken?</label>
          <GrowTextarea placeholder="e.g. 15 min candle close / No" value={f.extraConfirmation} onChange={set("extraConfirmation")} />
        </div>
        <div>
          <label className="label">What I did wrong</label>
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {MISTAKE_TAGS.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => set("mistake")(f.mistake.includes(t) ? f.mistake : (f.mistake ? f.mistake + ", " : "") + t)}
                className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] text-muted hover:border-accent hover:text-accent"
              >
                + {t}
              </button>
            ))}
          </div>
          <GrowTextarea placeholder="RM / PF / Bias / EX or anything else" value={f.mistake} onChange={set("mistake")} />
        </div>
        <div>
          <label className="label">Zone</label>
          <GrowTextarea placeholder="e.g. 1H supply, 15m demand" value={f.zone} onChange={set("zone")} />
        </div>
        <div className="md:col-span-2">
          <label className="label">Notes</label>
          <GrowTextarea placeholder="Anything else worth remembering" value={f.notes} onChange={set("notes")} />
        </div>
      </div>

      {error && <p className="rounded-md border border-sl/40 bg-sl/10 px-3 py-2 text-sm text-sl">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {onCancel && (
          <button type="button" className="btn-ghost w-full sm:w-auto" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary w-full py-3 sm:w-auto sm:py-2" disabled={saving}>
          {saving ? "Saving…" : initial ? "Save changes" : "Add trade"}
        </button>
      </div>
    </form>
  );
}

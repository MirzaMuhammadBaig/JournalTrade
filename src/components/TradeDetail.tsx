"use client";

import type { ReactNode } from "react";
import type { Trade, TradeInput } from "@/lib/types";
import { fieldHint, fieldQuestion } from "@/lib/fields";
import { chartUrl } from "@/lib/filters";
import { ChartImg } from "./ChartImg";

/** "2026-12-09" -> "Wed, 9 Dec 2026" in the reader's own locale (UTC so the day never shifts). */
export function formatTradeDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, day)),
  );
}

const filled = (v: unknown) => v != null && v !== "";

/** A titled card that is left out entirely when it would be empty. */
function Section({ title, show = true, children }: { title: string; show?: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-4 text-base font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** A question (or label) with its answer, sized for comfortable reading. */
function Answer({ q, a, wide }: { q: ReactNode; a: string | null; wide?: boolean }) {
  if (!filled(a)) return null;
  return (
    <div className={`min-w-0 ${wide ? "md:col-span-2" : ""}`}>
      <dt className="text-xs font-medium leading-snug text-muted">{q}</dt>
      <dd className="mt-1 max-w-prose whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">{a}</dd>
    </div>
  );
}

/** An answer whose question comes from the field registry, so it matches the form and the downloads. */
function Field({ k, value, wide }: { k: keyof TradeInput; value: string | null; wide?: boolean }) {
  const hint = fieldHint(k);
  return (
    <Answer
      q={
        <>
          {fieldQuestion(k)}
          {hint && <span className="ml-1 font-normal opacity-80">{hint}</span>}
        </>
      }
      a={value}
      wide={wide}
    />
  );
}

/** A yes/no answer, coloured by whether "Yes" is the good outcome. */
function YesNo({ k, value, yesIs }: { k: keyof TradeInput; value: boolean | null; yesIs: "good" | "bad" | "neutral" }) {
  if (value == null) return null;
  const tone = yesIs === "neutral" ? "text-foreground" : (value ? yesIs === "good" : yesIs === "bad") ? "text-tp" : "text-sl";
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium leading-snug text-muted">{fieldQuestion(k)}</dt>
      <dd className={`mt-1 text-[15px] font-semibold ${tone}`}>{value ? "Yes" : "No"}</dd>
    </div>
  );
}

/** A small fact tile: label above, value large. */
function Fact({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 px-3 py-2.5">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className={`mt-0.5 truncate text-base font-semibold ${tone ?? ""}`}>{value ?? <span className="font-normal text-muted">—</span>}</dd>
    </div>
  );
}

function RatingTile({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex-1 rounded-lg border border-border bg-background/40 px-3 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-3xl font-semibold leading-none tabular-nums">
        {value ?? "–"}
        <span className="text-sm font-normal text-muted">/10</span>
      </div>
      <div className="mt-2.5 grid grid-cols-10 gap-0.5" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`h-1.5 rounded-full ${value != null && i < value ? "bg-accent" : "bg-border"}`} />
        ))}
      </div>
    </div>
  );
}

const RESULT_STYLE: Record<NonNullable<Trade["result"]>, { label: string; cls: string }> = {
  TP: { label: "Take profit", cls: "bg-tp/15 text-tp ring-tp/30" },
  SL: { label: "Stop loss", cls: "bg-sl/15 text-sl ring-sl/30" },
  BE: { label: "Breakeven", cls: "bg-be/15 text-be ring-be/30" },
};

/** Everything about one trade, laid out for reading, with its charts. */
export function TradeDetail({
  t,
  onOpenChart,
  onAddOutcome,
}: {
  t: Trade;
  onOpenChart: (index: number) => void;
  onAddOutcome?: () => void;
}) {
  const change = t.ratingBefore != null && t.ratingAfter != null ? t.ratingAfter - t.ratingBefore : null;
  const mistakes = (t.mistake ?? "").split(",").map((x) => x.trim()).filter((x) => ["RM", "PF", "Bias", "EX"].includes(x));
  const reads = [
    { tf: "4H", s: t.strength4h, v: t.volume4h },
    { tf: "1H", s: t.strength1h, v: t.volume1h },
    { tf: "5m", s: t.strength5m, v: t.volume5m },
  ];

  return (
    <div className="space-y-4">
      {/* Summary */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {t.result ? (
            <span className={`rounded-lg px-3 py-1.5 text-lg font-bold ring-1 ${RESULT_STYLE[t.result].cls}`}>
              {t.result} <span className="text-sm font-medium opacity-80">· {RESULT_STYLE[t.result].label}</span>
            </span>
          ) : (
            <span className="rounded-lg border border-dashed border-be px-3 py-1.5 text-base font-semibold text-be">Outcome pending</span>
          )}
          {t.direction && (
            <span className={`rounded-lg px-3 py-1.5 text-base font-semibold ${t.direction === "Buy" ? "bg-tp/15 text-tp" : "bg-sl/15 text-sl"}`}>
              {t.direction}
            </span>
          )}
          {t.aPlus === true && <span className="rounded-lg bg-tp/15 px-3 py-1.5 text-sm font-bold text-tp">A+ setup</span>}
          {t.doubt === true && <span className="rounded-lg bg-be/15 px-3 py-1.5 text-sm font-semibold text-be">Had doubt</span>}
          {t.overtrade === true && <span className="rounded-lg bg-sl/15 px-3 py-1.5 text-sm font-semibold text-sl">Overtrade</span>}
        </div>

        {/* The date is the page title just above, so only the times are shown here. */}
        {(t.entryTime || t.exitTime) && (
          <p className="font-mono text-sm text-muted">
            Entry {t.entryTime ?? "—"} <span aria-hidden="true">→</span> Exit {t.exitTime ?? "—"}
          </p>
        )}

        {!t.result && onAddOutcome && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-be/40 bg-be/10 px-3 py-2.5">
            <p className="text-sm">The result, the trade details and your after-trade rating have not been added yet.</p>
            <button className="btn-primary" onClick={onAddOutcome}>
              Add outcome
            </button>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Fact label="Bias" value={t.bias} />
          <Fact label="Convinced by" value={t.conviction} />
          <Fact label="Liquidity" value={t.liquidity} />
          <Fact label="Planned R:R" value={t.rr != null ? `1 : ${t.rr}` : null} />
          <Fact label="R:R reached" value={t.rrReached != null ? `${t.rrReached}R` : null} />
          <Fact label="Overtrade" value={t.overtrade == null ? null : t.overtrade ? "Yes" : "No"} tone={t.overtrade ? "text-sl" : t.overtrade === false ? "text-tp" : ""} />
        </dl>

        <div>
          <div className="flex gap-2">
            <RatingTile label="Rating before" value={t.ratingBefore} />
            <RatingTile label="Rating after" value={t.ratingAfter} />
          </div>
          {change != null && change !== 0 && (
            <p className={`mt-2 text-sm font-medium ${change > 0 ? "text-tp" : "text-sl"}`}>
              {change > 0 ? `Rated ${change} higher after the trade` : `Rated ${-change} lower after the trade`}
            </p>
          )}
        </div>
      </section>

      {/* Charts */}
      <Section title="Charts" show={t.charts.length > 0}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {t.charts.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenChart(i)}
              className="group overflow-hidden rounded-lg border border-border bg-background text-left transition-colors hover:border-accent focus-visible:border-accent"
              aria-label={`View ${c.tf} chart full screen`}
            >
              <div className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="rounded bg-accent-soft px-2 py-0.5 text-sm font-semibold text-accent">{c.tf}</span>
                <span className="text-muted group-hover:text-accent">Tap to view and zoom</span>
              </div>
              <ChartImg src={chartUrl(c.id)} alt={`${c.tf} chart`} width={c.width} height={c.height} className="h-auto w-full" />
            </button>
          ))}
        </div>
      </Section>

      {/* Market read */}
      <Section title="Market read" show={reads.some((r) => filled(r.s) || filled(r.v))}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {reads.map((r) => (
            <div key={r.tf} className="rounded-lg border border-border p-3">
              <div className="mb-2 inline-block rounded bg-accent-soft px-2 py-0.5 text-sm font-semibold text-accent">{r.tf}</div>
              {filled(r.s) || filled(r.v) ? (
                <dl className="space-y-3">
                  <Answer q="Strength and momentum" a={r.s} />
                  <Answer q="Volume" a={r.v} />
                </dl>
              ) : (
                <p className="text-sm text-muted">Not filled</p>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Setup"
        show={[t.slPlacement, t.slSize, t.confirmation, t.extraConfirmation, t.zone].some(filled) || t.aPlus != null}
      >
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          <Field k="slPlacement" value={t.slPlacement} />
          <Field k="slSize" value={t.slSize} />
          <Field k="confirmation" value={t.confirmation} />
          <Field k="extraConfirmation" value={t.extraConfirmation} />
          <Field k="zone" value={t.zone} />
          <YesNo k="aPlus" value={t.aPlus} yesIs="good" />
        </dl>
      </Section>

      <Section title="Outcome" show={[t.priceAction, t.sweep, t.afterExit].some(filled)}>
        <dl className="space-y-4">
          <Field k="priceAction" value={t.priceAction} wide />
          <Field k="sweep" value={t.sweep} wide />
          <Field k="afterExit" value={t.afterExit} wide />
        </dl>
      </Section>

      <Section
        title="Discipline check"
        show={
          [t.panicCut, t.missedCut, t.fomoEntry, t.mistake, t.doubtReason, t.ruleDeviation].some(filled) ||
          t.overtrade != null ||
          t.doubt != null
        }
      >
        <dl className="space-y-4">
          <YesNo k="doubt" value={t.doubt} yesIs="bad" />
          <Field k="doubtReason" value={t.doubtReason} wide />
          <Field k="panicCut" value={t.panicCut} wide />
          <Field k="missedCut" value={t.missedCut} wide />
          <Field k="fomoEntry" value={t.fomoEntry} wide />
          <Field k="ruleDeviation" value={t.ruleDeviation} wide />
          {t.overtrade != null && (
            <div>
              <dt className="text-xs font-medium text-muted">{fieldQuestion("overtrade")}</dt>
              <dd className={`mt-1 text-[15px] font-semibold ${t.overtrade ? "text-sl" : "text-tp"}`}>{t.overtrade ? "Yes" : "No"}</dd>
            </div>
          )}
          {filled(t.mistake) && (
            <div>
              <dt className="text-xs font-medium text-muted">{fieldQuestion("mistake")}</dt>
              <dd className="mt-1.5">
                {mistakes.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {mistakes.map((m) => (
                      <span key={m} className="rounded-full bg-sl/15 px-2.5 py-0.5 text-xs font-semibold text-sl">
                        {m}
                      </span>
                    ))}
                  </div>
                )}
                <p className="max-w-prose whitespace-pre-wrap break-words text-[15px] leading-relaxed">{t.mistake}</p>
              </dd>
            </div>
          )}
        </dl>
      </Section>

      <Section title="Notes" show={filled(t.notes)}>
        <p className="max-w-prose whitespace-pre-wrap break-words text-[15px] leading-relaxed">{t.notes}</p>
      </Section>

      <p className="px-1 text-xs text-muted">
        Saved in {t.source === "neon" ? "Neon" : "MongoDB"} · logged {new Date(t.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
      </p>
    </div>
  );
}

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Trade, TradeFilters } from "@/lib/types";
import { DAY_NAMES, FILTER_KEYS, MONTH_NAMES, applyFilters, dayOfWeek, isoWeek } from "@/lib/filters";
import { deleteTradeRequest, fetchTrades } from "@/lib/client";
import { TradeCard, tradeHref } from "@/components/TradeCard";
import { TradeForm } from "@/components/TradeForm";

const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function DataPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <DataView />
    </Suspense>
  );
}

function DataView() {
  const router = useRouter();
  const sp = useSearchParams();
  const [all, setAll] = useState<Trade[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Table on wide screens, cards on phones, until the user picks one explicitly.
  const isWide = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 768px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => true,
  );
  const [viewChoice, setViewChoice] = useState<"table" | "cards" | null>(null);
  const view = viewChoice ?? (isWide ? "table" : "cards");
  const setView = setViewChoice;
  // Filters open on desktop, collapsed on phones, until toggled.
  const [filtersChoice, setFiltersChoice] = useState<boolean | null>(null);
  const filtersOpen = filtersChoice ?? isWide;
  const [editing, setEditing] = useState<Trade | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);

  // Filters live in the URL so a filtered view can be bookmarked / shared.
  const filters = useMemo<TradeFilters>(() => {
    const f: TradeFilters = {};
    for (const k of FILTER_KEYS) {
      const v = sp.get(k);
      if (v) f[k] = v;
    }
    return f;
  }, [sp]);

  const setFilter = useCallback(
    (k: keyof TradeFilters, v: string) => {
      const next = new URLSearchParams(sp.toString());
      if (v) next.set(k, v);
      else next.delete(k);
      router.replace(`/data?${next.toString()}`, { scroll: false });
    },
    [router, sp],
  );

  useEffect(() => {
    let alive = true;
    fetchTrades()
      .then((t) => alive && setAll(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => (all ? applyFilters(all, filters) : []), [all, filters]);

  // Dropdown choices come from what you have actually logged.
  const pairs = useMemo(() => [...new Set((all ?? []).map((t) => t.pair).filter((p): p is string => !!p))].sort(), [all]);
  const fibs = useMemo(
    () => [...new Set((all ?? []).map((t) => t.fibLevel?.trim()).filter((p): p is string => !!p))].sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b)),
    [all],
  );

  const years = useMemo(
    () => Array.from(new Set((all ?? []).map((t) => t.tradeDate.slice(0, 4)))).sort().reverse(),
    [all],
  );

  const stats = useMemo(() => {
    const n = rows.length;
    const tp = rows.filter((t) => t.result === "TP").length;
    const sl = rows.filter((t) => t.result === "SL").length;
    const be = rows.filter((t) => t.result === "BE").length;
    const closed = tp + sl;
    const winRate = closed ? Math.round((tp / closed) * 100) : null;
    // Net R: TP = +rr, SL = -1, BE = 0 (approximation for quick reading)
    const netR = rows.reduce((acc, t) => acc + (t.result === "TP" ? (t.rr ?? 0) : t.result === "SL" ? -1 : 0), 0);
    const avg = (vals: (number | null)[]) => {
      const v = vals.filter((x): x is number => x != null);
      return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null;
    };
    return {
      n, tp, sl, be, winRate, netR,
      avgBefore: avg(rows.map((t) => t.ratingBefore)),
      avgAfter: avg(rows.map((t) => t.ratingAfter)),
    };
  }, [rows]);

  const exportHref = (format: "csv" | "json") => {
    const q = new URLSearchParams(sp.toString());
    q.set("format", format);
    return `/api/trades?${q.toString()}`;
  };

  const activeCount = Object.keys(filters).length;

  async function onDelete(t: Trade) {
    if (!confirm(`Delete trade on ${t.tradeDate}? Its charts are deleted too. This cannot be undone.`)) return;
    try {
      await deleteTradeRequest(t);
      setAll((p) => (p ?? []).filter((x) => x.id !== t.id));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  function openRow(e: React.MouseEvent, t: Trade) {
    if (window.getSelection()?.toString()) return; // selecting text, not opening
    if (e.ctrlKey || e.metaKey) window.open(tradeHref(t), "_blank");
    else router.push(tradeHref(t));
  }

  function startEdit(t: Trade) {
    setEditing(t);
    setSaveWarning(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onSaved(t: Trade, warning?: string) {
    setAll((p) => (p ?? []).map((x) => (x.id === t.id ? t : x)));
    setEditing(null);
    setSaveWarning(warning ?? null);
  }

  return (
    <div className="space-y-5">
      {/* Filters */}
      <section className="card p-4">
        <div className={`flex items-center justify-between ${filtersOpen ? "mb-3" : ""}`}>
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-semibold"
            onClick={() => setFiltersChoice(!filtersOpen)}
            aria-expanded={filtersOpen}
          >
            <span className={`inline-block text-xs text-muted transition-transform ${filtersOpen ? "rotate-90" : ""}`}>▶</span>
            Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">{activeCount}</span>
            )}
          </button>
          {activeCount > 0 && (
            <button className="text-xs text-accent hover:underline" onClick={() => router.replace("/data")}>
              Clear all
            </button>
          )}
        </div>
        <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 ${filtersOpen ? "" : "hidden"}`}>
          <div>
            <label className="label">Year</label>
            <select className="field" value={filters.year ?? ""} onChange={(e) => setFilter("year", e.target.value)}>
              <option value="">All</option>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Month</label>
            <select className="field" value={filters.month ?? ""} onChange={(e) => setFilter("month", e.target.value)}>
              <option value="">All</option>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">ISO week</label>
            <input type="number" min={1} max={53} className="field" placeholder="1–53" value={filters.week ?? ""} onChange={(e) => setFilter("week", e.target.value)} />
          </div>
          <div>
            <label className="label">Day</label>
            <select className="field" value={filters.day ?? ""} onChange={(e) => setFilter("day", e.target.value)}>
              <option value="">All</option>
              {[...DAY_NAMES.slice(1), DAY_NAMES[0]].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Entry from</label>
            <input type="time" className="field" value={filters.timeFrom ?? ""} onChange={(e) => setFilter("timeFrom", e.target.value)} />
          </div>
          <div>
            <label className="label">Entry to</label>
            <input type="time" className="field" value={filters.timeTo ?? ""} onChange={(e) => setFilter("timeTo", e.target.value)} />
          </div>
          <div>
            <label className="label">Exact date</label>
            <input type="date" className="field" value={filters.date ?? ""} onChange={(e) => setFilter("date", e.target.value)} />
          </div>
          <div>
            <label className="label">From date</label>
            <input type="date" className="field" value={filters.from ?? ""} onChange={(e) => setFilter("from", e.target.value)} />
          </div>
          <div>
            <label className="label">To date</label>
            <input type="date" className="field" value={filters.to ?? ""} onChange={(e) => setFilter("to", e.target.value)} />
          </div>
          <div>
            <label className="label">Direction</label>
            <select className="field" value={filters.direction ?? ""} onChange={(e) => setFilter("direction", e.target.value)}>
              <option value="">All</option>
              <option>Buy</option>
              <option>Sell</option>
            </select>
          </div>
          <div>
            <label className="label">Result</label>
            <select className="field" value={filters.result ?? ""} onChange={(e) => setFilter("result", e.target.value)}>
              <option value="">All</option>
              <option>TP</option>
              <option>SL</option>
              <option>BE</option>
              <option value="Pending">Pending (no outcome yet)</option>
            </select>
          </div>
          <div>
            <label className="label">Pair</label>
            <select className="field" value={filters.pair ?? ""} onChange={(e) => setFilter("pair", e.target.value)}>
              <option value="">All</option>
              {pairs.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Fib level</label>
            <select className="field" value={filters.fib ?? ""} onChange={(e) => setFilter("fib", e.target.value)}>
              <option value="">All</option>
              {fibs.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Liquidity</label>
            <select className="field" value={filters.liquidity ?? ""} onChange={(e) => setFilter("liquidity", e.target.value)}>
              <option value="">All</option>
              <option>Internal</option>
              <option>External</option>
            </select>
          </div>
          <div>
            <label className="label">Convinced by</label>
            <select className="field" value={filters.conviction ?? ""} onChange={(e) => setFilter("conviction", e.target.value)}>
              <option value="">All</option>
              <option>Myself</option>
              <option>Market</option>
            </select>
          </div>
          <div>
            <label className="label">Overtrade</label>
            <select className="field" value={filters.overtrade ?? ""} onChange={(e) => setFilter("overtrade", e.target.value)}>
              <option value="">All</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </div>
          <div>
            <label className="label">Rating before ≥</label>
            <select className="field" value={filters.ratingBeforeMin ?? ""} onChange={(e) => setFilter("ratingBeforeMin", e.target.value)}>
              <option value="">Any</option>
              {RATINGS.map((n) => (
                <option key={n} value={n}>
                  {n}/10
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Rating after ≥</label>
            <select className="field" value={filters.ratingAfterMin ?? ""} onChange={(e) => setFilter("ratingAfterMin", e.target.value)}>
              <option value="">Any</option>
              {RATINGS.map((n) => (
                <option key={n} value={n}>
                  {n}/10
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Bias</label>
            <input className="field" placeholder="Bearish…" value={filters.bias ?? ""} onChange={(e) => setFilter("bias", e.target.value)} />
          </div>
          <div className="col-span-2 sm:col-span-3 lg:col-span-3">
            <label className="label">Search any text</label>
            <input className="field" placeholder="CHOCH, sweep, 1H zone…" value={filters.q ?? ""} onChange={(e) => setFilter("q", e.target.value)} />
          </div>
          <div className="col-span-2 sm:col-span-3 lg:col-span-3">
            <label className="label">Mistake contains</label>
            <input className="field" placeholder="RM, PF, Bias, EX…" value={filters.mistake ?? ""} onChange={(e) => setFilter("mistake", e.target.value)} />
          </div>
        </div>
      </section>

      {/* Summary + actions */}
      <section className="space-y-3">
        {/* gap-px over a border-coloured background draws clean grid lines at any column count */}
        <div className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border text-sm lg:grid-cols-8">
          <Stat label="Trades" value={stats.n} />
          <Stat label="TP" value={stats.tp} cls="text-tp" />
          <Stat label="SL" value={stats.sl} cls="text-sl" />
          <Stat label="BE" value={stats.be} cls="text-be" />
          <Stat label="Win rate" value={stats.winRate == null ? "—" : `${stats.winRate}%`} />
          <Stat
            label="Net R"
            value={stats.netR > 0 ? `+${stats.netR.toFixed(1)}` : stats.netR.toFixed(1)}
            cls={stats.netR >= 0 ? "text-tp" : "text-sl"}
          />
          <Stat label="Avg before" value={stats.avgBefore ?? "—"} />
          <Stat label="Avg after" value={stats.avgAfter ?? "—"} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-border text-xs">
            {(["table", "cards"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-2 capitalize ${view === v ? "bg-accent-soft text-accent" : "bg-card text-muted"}`}>
                {v}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            <a className="btn-ghost" href={exportHref("csv")} download>
              <span className="sm:hidden">CSV</span>
              <span className="hidden sm:inline">Download CSV</span>
            </a>
            <a className="btn-ghost" href={exportHref("json")} download>
              <span className="sm:hidden">JSON</span>
              <span className="hidden sm:inline">Download JSON</span>
            </a>
          </div>
        </div>
      </section>

      {error && <p className="card p-4 text-sm text-sl">{error}</p>}
      {!error && all === null && <p className="text-sm text-muted">Loading…</p>}
      {all && rows.length === 0 && <p className="card p-6 text-center text-sm text-muted">No trades match these filters.</p>}

      {saveWarning && <p className="rounded-md border border-be/40 bg-be/10 px-3 py-2 text-sm text-be">{saveWarning}</p>}

      {editing && (
        <div className="card p-5">
          <h2 className="mb-4 text-base font-semibold">
            {editing.result ? "Edit trade" : "Add the outcome"} · {editing.tradeDate}
          </h2>
          <TradeForm key={editing.id} initial={editing} onSaved={onSaved} onCancel={() => setEditing(null)} />
        </div>
      )}

      {rows.length > 0 && view === "cards" && (
        <div className="space-y-3">
          {rows.map((t) => (
            <TradeCard key={t.id} t={t} onEdit={startEdit} onDelete={onDelete} />
          ))}
        </div>
      )}

      {rows.length > 0 && view === "table" && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[1400px] text-left text-sm">
            <thead className="bg-background text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>#</Th>
                <Th>Date</Th>
                <Th>Pair</Th>
                <Th>Day</Th>
                <Th>Wk</Th>
                <Th>Time</Th>
                <Th>Dir</Th>
                <Th>Result</Th>
                <Th>Fib</Th>
                <Th>Liquidity</Th>
                <Th>Convinced</Th>
                <Th>Rating</Th>
                <Th>Overtrade</Th>
                <Th>Charts</Th>
                <Th>R:R</Th>
                <Th>Reached</Th>
                <Th>Bias</Th>
                <Th>SL place</Th>
                <Th>Confirmation</Th>
                <Th>Price action</Th>
                <Th>Sweep</Th>
                <Th>Extra conf.</Th>
                <Th>Wrong</Th>
                <Th>Zone</Th>
                <Th>DB</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border align-top">
              {rows.map((t, i) => {
                const cell = "line-clamp-2";
                return (
                  <tr
                    key={t.id}
                    className="cursor-pointer hover:bg-background/60"
                    onClick={(e) => openRow(e, t)}
                    onAuxClick={(e) => e.button === 1 && window.open(tradeHref(t), "_blank")}
                  >
                    <Td className="text-muted">{String(rows.length - i).padStart(2, "0")}</Td>
                    <Td className="font-mono whitespace-nowrap">
                      {/* A real link so keyboard users can reach each trade too. */}
                      <Link href={tradeHref(t)} className="text-foreground hover:text-accent hover:underline" onClick={(e) => e.stopPropagation()}>
                        {t.tradeDate}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap font-semibold">{t.pair ?? "—"}</Td>
                    <Td>{dayOfWeek(t.tradeDate)}</Td>
                    <Td>{isoWeek(t.tradeDate)}</Td>
                    <Td className="font-mono whitespace-nowrap text-xs">
                      {t.entryTime ?? "—"}
                      <br />
                      {t.exitTime ?? "—"}
                    </Td>
                    <Td className={t.direction === "Buy" ? "text-tp font-medium" : t.direction === "Sell" ? "text-sl font-medium" : "text-muted"}>
                      {t.direction ?? "—"}
                    </Td>
                    <Td className={`font-semibold ${t.result === "TP" ? "text-tp" : t.result === "SL" ? "text-sl" : t.result === "BE" ? "text-be" : "text-muted"}`}>
                      {t.result ?? "Pending"}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{t.fibLevel ?? "—"}</Td>
                    <Td>{t.liquidity ?? "—"}</Td>
                    <Td>{t.conviction ?? "—"}</Td>
                    <Td className="whitespace-nowrap" >
                      {t.ratingBefore == null && t.ratingAfter == null ? "—" : `${t.ratingBefore ?? "–"} → ${t.ratingAfter ?? "–"}`}
                    </Td>
                    <Td className={t.overtrade ? "font-medium text-sl" : ""}>{t.overtrade == null ? "—" : t.overtrade ? "Yes" : "No"}</Td>
                    <Td>{t.charts.length ? t.charts.map((c) => c.tf).join(" ") : "—"}</Td>
                    <Td>{t.rr ?? "—"}</Td>
                    <Td>{t.rrReached ?? "—"}</Td>
                    <Td>{t.bias ?? "—"}</Td>
                    <Td className="max-w-[160px]"><div className={cell}>{t.slPlacement}</div></Td>
                    <Td className="max-w-[220px]"><div className={cell}>{t.confirmation}</div></Td>
                    <Td className="max-w-[320px]"><div className={cell}>{t.priceAction}</div></Td>
                    <Td className="max-w-[200px]"><div className={cell}>{t.sweep}</div></Td>
                    <Td className="max-w-[160px]"><div className={cell}>{t.extraConfirmation}</div></Td>
                    <Td className="max-w-[160px]"><div className={cell}>{t.mistake}</div></Td>
                    <Td className="max-w-[140px]"><div className={cell}>{t.zone}</div></Td>
                    <Td className="text-[10px] uppercase text-muted">{t.source}</Td>
                    <Td className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button className="mr-2 text-xs text-accent hover:underline" onClick={() => startEdit(t)}>{t.result ? "Edit" : "Outcome"}</button>
                      <button className="text-xs text-sl hover:underline" onClick={() => onDelete(t)}>Delete</button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-3 py-2 text-[11px] text-muted">Tap a row to open the trade. Scroll sideways for more columns.</p>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, cls }: { label: string; value: string | number; cls?: string }) {
  return (
    <div className={`bg-card px-3 py-2 sm:px-4 ${cls ?? ""}`}>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
      <div className="text-base font-semibold">{value}</div>
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="px-3 py-2 font-medium">{children}</th>;
}

function Td({ children, className, onClick }: { children?: React.ReactNode; className?: string; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <td className={`px-3 py-2 ${className ?? ""}`} onClick={onClick}>
      {children}
    </td>
  );
}

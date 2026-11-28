import type { Trade, TradeFilters } from "./types";

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export function dayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** ISO-8601 week number (weeks start Monday). */
export function isoWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function includes(hay: string | null | undefined, needle: string) {
  return (hay ?? "").toLowerCase().includes(needle.toLowerCase());
}

export function applyFilters(trades: Trade[], f: TradeFilters): Trade[] {
  return trades.filter((t) => {
    if (f.year && t.tradeDate.slice(0, 4) !== f.year) return false;
    if (f.month && Number(t.tradeDate.slice(5, 7)) !== Number(f.month)) return false;
    if (f.week && isoWeek(t.tradeDate) !== Number(f.week)) return false;
    if (f.day && dayOfWeek(t.tradeDate) !== f.day) return false;
    if (f.date && t.tradeDate !== f.date) return false;
    if (f.from && t.tradeDate < f.from) return false;
    if (f.to && t.tradeDate > f.to) return false;
    if (f.timeFrom && (t.entryTime ?? "") < f.timeFrom) return false;
    if (f.timeTo && (t.entryTime ?? "zz") > f.timeTo) return false;
    if (f.direction && t.direction !== f.direction) return false;
    if (f.result && t.result !== f.result) return false;
    if (f.liquidity && t.liquidity !== f.liquidity) return false;
    if (f.conviction && t.conviction !== f.conviction) return false;
    if (f.bias && !includes(t.bias, f.bias)) return false;
    if (f.mistake && !includes(t.mistake, f.mistake)) return false;
    if (f.q) {
      const blob = [
        t.bias, t.slPlacement, t.confirmation, t.priceAction, t.sweep,
        t.extraConfirmation, t.mistake, t.zone, t.notes, t.tradeDate,
      ].join(" ");
      if (!includes(blob, f.q)) return false;
    }
    return true;
  });
}

export const FILTER_KEYS: (keyof TradeFilters)[] = [
  "year", "month", "week", "day", "date", "from", "to", "timeFrom", "timeTo",
  "direction", "result", "liquidity", "conviction", "bias", "mistake", "q",
];

export function filtersFromSearchParams(sp: URLSearchParams): TradeFilters {
  const f: TradeFilters = {};
  for (const k of FILTER_KEYS) {
    const v = sp.get(k);
    if (v) f[k] = v;
  }
  return f;
}

export const EXPORT_COLUMNS: { key: keyof Trade | "day" | "week"; label: string }[] = [
  { key: "tradeDate", label: "Date" },
  { key: "day", label: "Day" },
  { key: "week", label: "ISO Week" },
  { key: "entryTime", label: "Entry Time" },
  { key: "exitTime", label: "Exit Time" },
  { key: "direction", label: "Buy/Sell" },
  { key: "result", label: "SL/TP/BE" },
  { key: "liquidity", label: "Liquidity" },
  { key: "conviction", label: "Convinced By" },
  { key: "rr", label: "R:R" },
  { key: "rrReached", label: "RR Reached Before SL" },
  { key: "bias", label: "Bias" },
  { key: "slPlacement", label: "SL Placement" },
  { key: "confirmation", label: "Confirmation" },
  { key: "priceAction", label: "Price Action / 1:1 Behaviour" },
  { key: "sweep", label: "SL/TP Sweep?" },
  { key: "extraConfirmation", label: "Extra Confirmation?" },
  { key: "mistake", label: "What I Did Wrong" },
  { key: "zone", label: "Zone" },
  { key: "notes", label: "Notes" },
  { key: "source", label: "Stored In" },
  { key: "createdAt", label: "Created At" },
];

export function exportRow(t: Trade): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const c of EXPORT_COLUMNS) {
    if (c.key === "day") out[c.label] = dayOfWeek(t.tradeDate);
    else if (c.key === "week") out[c.label] = isoWeek(t.tradeDate);
    else out[c.label] = t[c.key] as string | number | null;
  }
  return out;
}

export function toCSV(trades: Trade[]): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const header = EXPORT_COLUMNS.map((c) => esc(c.label)).join(",");
  const lines = trades.map((t) => {
    const r = exportRow(t);
    return EXPORT_COLUMNS.map((c) => esc(r[c.label])).join(",");
  });
  return "﻿" + [header, ...lines].join("\r\n");
}

export function formatBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

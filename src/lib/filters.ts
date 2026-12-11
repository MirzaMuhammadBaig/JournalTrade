import { TEXT_FIELD_KEYS, TRADE_FIELDS } from "./fields";
import { CHART_TFS, type Trade, type TradeFilters } from "./types";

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
  const q = f.q?.toLowerCase();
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
    if (f.result) {
      if (f.result === "Pending" ? t.result !== null : t.result !== f.result) return false;
    }
    if (f.liquidity && t.liquidity !== f.liquidity) return false;
    if (f.pair && (t.pair ?? "").toUpperCase() !== f.pair.toUpperCase()) return false;
    if (f.fib && (t.fibLevel ?? "").trim() !== f.fib.trim()) return false;
    if (f.conviction && t.conviction !== f.conviction) return false;
    if (f.overtrade && t.overtrade !== (f.overtrade === "Yes")) return false;
    if (f.ratingBeforeMin && (t.ratingBefore ?? 0) < Number(f.ratingBeforeMin)) return false;
    if (f.ratingAfterMin && (t.ratingAfter ?? 0) < Number(f.ratingAfterMin)) return false;
    if (f.bias && !includes(t.bias, f.bias)) return false;
    if (f.mistake && !includes(t.mistake, f.mistake)) return false;
    if (q) {
      const blob = [t.tradeDate, ...TEXT_FIELD_KEYS.map((k) => t[k])].join(" ").toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

export const FILTER_KEYS: (keyof TradeFilters)[] = [
  "year", "month", "week", "day", "date", "from", "to", "timeFrom", "timeTo",
  "pair", "fib", "direction", "result", "liquidity", "conviction", "overtrade", "ratingBeforeMin", "ratingAfterMin",
  "bias", "mistake", "q",
];

export function filtersFromSearchParams(sp: URLSearchParams): TradeFilters {
  const f: TradeFilters = {};
  for (const k of FILTER_KEYS) {
    const v = sp.get(k);
    if (v) f[k] = v;
  }
  return f;
}

export function chartUrl(id: string, size: "full" | "thumb" = "full") {
  return size === "thumb" ? `/api/charts/${id}?size=thumb` : `/api/charts/${id}`;
}

/** Column order for CSV / JSON exports, built from the field registry. */
export function exportLabels(): string[] {
  return [
    "Date", "Day", "ISO Week",
    ...TRADE_FIELDS.filter((f) => f.key !== "tradeDate").map((f) => f.label),
    ...CHART_TFS.map((tf) => `${tf} Chart`),
    "Stored In", "Created At",
  ];
}

/** One export row. `origin` turns chart links into absolute URLs that open from the file. */
export function exportRow(t: Trade, origin = ""): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {
    Date: t.tradeDate,
    Day: dayOfWeek(t.tradeDate),
    "ISO Week": isoWeek(t.tradeDate),
  };
  for (const f of TRADE_FIELDS) {
    if (f.key === "tradeDate") continue;
    const v = t[f.key];
    out[f.label] = typeof v === "boolean" ? (v ? "Yes" : "No") : v;
  }
  for (const tf of CHART_TFS) {
    const c = t.charts.find((x) => x.tf === tf);
    out[`${tf} Chart`] = c ? origin + chartUrl(c.id) : null;
  }
  out["Stored In"] = t.source;
  out["Created At"] = t.createdAt;
  return out;
}

export function toCSV(trades: Trade[], origin = ""): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const labels = exportLabels();
  const lines = trades.map((t) => {
    const r = exportRow(t, origin);
    return labels.map((l) => esc(r[l])).join(",");
  });
  // Leading BOM so Excel opens UTF-8 text correctly.
  return "﻿" + [labels.map(esc).join(","), ...lines].join("\r\n");
}

export function formatBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

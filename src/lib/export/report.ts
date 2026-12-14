// Turns a trade into a plain, ordered structure that the Word and PDF builders
// both render. Keeping the wording and the order here means every download
// reads the same way, and matches the questions shown in the app.
import { TRADE_FIELDS, fieldHint, fieldQuestion } from "../fields";
import { chartUrl, dayOfWeek, isoWeek } from "../filters";
import { CHART_TFS, type Trade, type TradeInput } from "../types";

type FieldKey = keyof TradeInput;

/** The same grouping the app uses, so a download reads like the trade page. */
const SECTIONS: { title: string; keys: FieldKey[] }[] = [
  { title: "Before the trade", keys: ["bias", "conviction", "ratingBefore"] },
  { title: "Trade details", keys: ["entryTime", "exitTime", "direction", "liquidity", "rr", "rrReached"] },
  { title: "Market read", keys: ["strength4h", "volume4h", "strength1h", "volume1h", "strength5m", "volume5m"] },
  { title: "Setup", keys: ["slPlacement", "slSize", "confirmation", "extraConfirmation", "zone", "aPlus"] },
  { title: "Outcome", keys: ["result", "ratingAfter", "priceAction", "sweep", "afterExit"] },
  { title: "Discipline check", keys: ["doubt", "doubtReason", "panicCut", "missedCut", "fomoEntry", "overtrade", "ruleDeviation", "mistake"] },
  { title: "Notes", keys: ["notes"] },
];

const KIND = new Map(TRADE_FIELDS.map((f) => [f.key, f.kind]));

/** One field as text. Returns null when the field was left empty. */
export function fieldValue(t: Trade, key: FieldKey): string | null {
  const v = t[key];
  if (v == null || v === "") return null;
  switch (KIND.get(key)) {
    case "bool":
      return v ? "Yes" : "No";
    case "rating":
      return `${v} / 10`;
    default:
      return String(v);
  }
}

export type ReportField = { question: string; hint?: string; value: string };
export type ReportSection = { title: string; fields: ReportField[] };
export type ReportChart = { tf: (typeof CHART_TFS)[number]; url: string };
export type TradeReport = {
  heading: string; // "Sat, 13 Dec 2026 — Sell, TP"
  sections: ReportSection[];
  charts: ReportChart[];
};

/** Long date for report headings, in a fixed locale so downloads read the same everywhere. */
export function longDate(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, day)),
  );
}

export function buildTradeReport(t: Trade, origin = ""): TradeReport {
  const parts = [t.direction, t.result ?? "Outcome pending"].filter(Boolean).join(", ");
  const sections = SECTIONS.map((s) => ({
    title: s.title,
    fields: s.keys
      .map((k): ReportField | null => {
        const value = fieldValue(t, k);
        return value === null ? null : { question: fieldQuestion(k), hint: fieldHint(k), value };
      })
      .filter((f): f is ReportField => f !== null),
  })).filter((s) => s.fields.length > 0);

  const charts = CHART_TFS.map((tf): ReportChart | null => {
    const c = t.charts.find((x) => x.tf === tf);
    return c ? { tf, url: origin + chartUrl(c.id) } : null;
  }).filter((c): c is ReportChart => c !== null);

  return { heading: `${longDate(t.tradeDate)} (${dayOfWeek(t.tradeDate)}, week ${isoWeek(t.tradeDate)})  ${parts}`, sections, charts };
}

/** One line describing which trades are in the file, e.g. "Filtered by: year 2026, result TP". */
export function filterSummary(filters: Record<string, string | undefined>): string {
  const labels: Record<string, string> = {
    year: "year",
    month: "month",
    week: "ISO week",
    day: "weekday",
    date: "date",
    from: "from",
    to: "to",
    timeFrom: "entry from",
    timeTo: "entry to",
    direction: "direction",
    result: "result",
    liquidity: "liquidity",
    conviction: "convinced by",
    overtrade: "overtrade",
    aPlus: "A+ setup",
    doubt: "doubt",
    ratingBeforeMin: "rating before at least",
    ratingAfterMin: "rating after at least",
    bias: "bias contains",
    mistake: "mistake contains",
    q: "text contains",
  };
  const used = Object.entries(filters)
    .filter(([k, v]) => v && labels[k])
    .map(([k, v]) => `${labels[k]} ${v}`);
  return used.length ? `Filtered by: ${used.join(", ")}` : "All trades";
}

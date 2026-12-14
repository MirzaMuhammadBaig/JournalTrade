// Single source of truth for every trade field. Validation, the Neon schema
// and row mapping, MongoDB normalisation, exports and text search all read
// from this list, so adding a field is one entry here plus its form input.
import type { TradeInput } from "./types";

export type FieldKind = "date" | "time" | "text" | "number" | "rating" | "bool" | "enum";

type FieldDef = {
  key: keyof TradeInput;
  column: string; // Neon column name (fixed whitelist, never user input)
  kind: FieldKind;
  label: string; // short column header, used by spreadsheet and CSV exports
  question: string; // what you read in the app and in the Word / PDF reports
  hint?: string; // extra wording shown after the question, in lighter type
  options?: readonly string[];
  required?: boolean;
};

export const TRADE_FIELDS = [
  // Before the trade
  {
    key: "bias",
    column: "bias",
    kind: "text",
    label: "Bias",
    question: "Bias",
  },
  {
    key: "conviction",
    column: "conviction",
    kind: "enum",
    label: "Convinced By",
    question: "Who convinced you to take the trade?",
    options: ["Myself", "Market"],
  },
  {
    key: "ratingBefore",
    column: "rating_before",
    kind: "rating",
    label: "Rating Before (/10)",
    question: "Rating before the trade",
  },
  // Trade details
  { key: "tradeDate", column: "trade_date", kind: "date", label: "Date", question: "Date", required: true },
  { key: "entryTime", column: "entry_time", kind: "time", label: "Entry Time", question: "Entry time" },
  { key: "exitTime", column: "exit_time", kind: "time", label: "Exit Time", question: "Exit time" },
  // Required once a result is set (see validate.ts)
  { key: "direction", column: "direction", kind: "enum", label: "Buy/Sell", question: "Direction", options: ["Buy", "Sell"] },
  { key: "liquidity", column: "liquidity", kind: "enum", label: "Liquidity", question: "Liquidity", options: ["Internal", "External"] },
  { key: "rr", column: "rr", kind: "number", label: "Planned R:R", question: "Planned R:R" },
  { key: "rrReached", column: "rr_reached", kind: "number", label: "R:R Reached Before SL", question: "R:R reached before SL" },
  // Market read
  { key: "strength4h", column: "strength_4h", kind: "text", label: "Strength & Momentum 4H", question: "Strength and momentum on the 4H" },
  { key: "strength1h", column: "strength_1h", kind: "text", label: "Strength & Momentum 1H", question: "Strength and momentum on the 1H" },
  { key: "strength5m", column: "strength_5m", kind: "text", label: "Strength & Momentum 5m", question: "Strength and momentum on the 5m" },
  { key: "volume4h", column: "volume_4h", kind: "text", label: "Volume 4H", question: "Volume on the 4H" },
  { key: "volume1h", column: "volume_1h", kind: "text", label: "Volume 1H", question: "Volume on the 1H" },
  { key: "volume5m", column: "volume_5m", kind: "text", label: "Volume 5m", question: "Volume on the 5m" },
  // Setup
  { key: "slPlacement", column: "sl_placement", kind: "text", label: "SL Placement", question: "Where did you place your stop loss?" },
  { key: "slSize", column: "sl_size", kind: "text", label: "SL Size", question: "How big was the stop loss?" },
  { key: "confirmation", column: "confirmation", kind: "text", label: "Confirmation", question: "What confirmation did you take?" },
  { key: "extraConfirmation", column: "extra_confirmation", kind: "text", label: "Extra Confirmation", question: "Did you take any extra confirmation?" },
  { key: "zone", column: "zone", kind: "text", label: "Zone", question: "Which zone did you trade from?" },
  { key: "aPlus", column: "a_plus", kind: "bool", label: "A+ Setup", question: "Was this an A+ setup?" },
  // Outcome
  { key: "result", column: "result", kind: "enum", label: "Result", question: "Result", options: ["TP", "SL", "BE"] },
  {
    key: "ratingAfter",
    column: "rating_after",
    kind: "rating",
    label: "Rating After (/10)",
    question: "Rating after the trade",
  },
  {
    key: "priceAction",
    column: "price_action",
    kind: "text",
    label: "Price Action After Entry",
    question: "Price action after entry",
    hint: "Did it hit 1:1, return to breakeven, go straight to 1:2, or stall in profit?",
  },
  {
    key: "sweep",
    column: "sweep",
    kind: "text",
    label: "SL/TP Sweep",
    question: "Did price sweep your SL or TP? Did the market make a Faah?",
  },
  { key: "afterExit", column: "after_exit", kind: "text", label: "After Exit", question: "After you exited, what did the market do?" },
  // Discipline check
  {
    key: "panicCut",
    column: "panic_cut",
    kind: "text",
    label: "Panic Cut",
    question: "Did you cut the trade in panic to protect running profit, instead of cutting for a genuine reason?",
  },
  {
    key: "missedCut",
    column: "missed_cut",
    kind: "text",
    label: "Missed Cut",
    question: "Did you fail to cut the trade when your rules, or a genuine reason, told you to?",
  },
  {
    key: "fomoEntry",
    column: "fomo_entry",
    kind: "text",
    label: "Early Entry / FOMO",
    question: "Did you enter early and give in to FOMO?",
  },
  { key: "overtrade", column: "overtrade", kind: "bool", label: "Overtrade", question: "Did you overtrade?" },
  { key: "doubt", column: "doubt", kind: "bool", label: "Doubt", question: "Did you have any doubt about this trade?" },
  { key: "doubtReason", column: "doubt_reason", kind: "text", label: "Doubt Reason", question: "What made you doubt it?" },
  {
    key: "ruleDeviation",
    column: "rule_deviation",
    kind: "text",
    label: "Special Rule / Deviation",
    question: "Did you use a special rule, or step away from your plan?",
  },
  { key: "mistake", column: "mistake", kind: "text", label: "What I Did Wrong", question: "What did you do wrong?" },
  { key: "notes", column: "notes", kind: "text", label: "Notes", question: "Notes" },
] as const satisfies readonly FieldDef[];

// Compile-time guard: every TradeInput key must have an entry above.
type Missing = Exclude<keyof TradeInput, (typeof TRADE_FIELDS)[number]["key"]>;
const _allFieldsCovered: [Missing] extends [never] ? true : Missing = true;
void _allFieldsCovered;

export const TEXT_FIELD_KEYS = TRADE_FIELDS.filter((f) => f.kind === "text").map((f) => f.key);

const BY_KEY = new Map(TRADE_FIELDS.map((f) => [f.key, f]));

/** The question for a field, as shown in the app and in the Word / PDF reports. */
export function fieldQuestion(key: keyof TradeInput): string {
  return BY_KEY.get(key)!.question;
}

/** Extra wording shown after the question, if any. */
export function fieldHint(key: keyof TradeInput): string | undefined {
  return (BY_KEY.get(key) as { hint?: string }).hint;
}

/** Longest text accepted per box: roughly four pages, far beyond any journal note. */
export const MAX_TEXT_LENGTH = 20_000;

export const SQL_TYPE: Record<FieldKind, string> = {
  date: "DATE",
  time: "TEXT",
  text: "TEXT",
  number: "REAL",
  rating: "SMALLINT",
  bool: "BOOLEAN",
  enum: "TEXT",
};

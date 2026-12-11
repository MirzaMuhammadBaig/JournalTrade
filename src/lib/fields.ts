// Single source of truth for every trade field. Validation, the Neon schema
// and row mapping, MongoDB normalisation, exports and text search all read
// from this list, so adding a field is one entry here plus its form input.
import type { TradeInput } from "./types";

export type FieldKind = "date" | "time" | "text" | "number" | "rating" | "bool" | "enum";

type FieldDef = {
  key: keyof TradeInput;
  column: string; // Neon column name (fixed whitelist, never user input)
  kind: FieldKind;
  label: string; // export / display label
  options?: readonly string[];
  required?: boolean;
};

export const TRADE_FIELDS = [
  // Before the trade
  { key: "tradeDate", column: "trade_date", kind: "date", label: "Date", required: true },
  { key: "pair", column: "pair", kind: "text", label: "Pair" },
  { key: "entryTime", column: "entry_time", kind: "time", label: "Entry Time" },
  { key: "direction", column: "direction", kind: "enum", label: "Buy/Sell", options: ["Buy", "Sell"] }, // required with a result (validate.ts)
  { key: "rr", column: "rr", kind: "number", label: "R:R" },
  { key: "fibLevel", column: "fib_level", kind: "text", label: "Fib Level" },
  { key: "bias", column: "bias", kind: "text", label: "Bias" },
  { key: "liquidity", column: "liquidity", kind: "enum", label: "Liquidity", options: ["Internal", "External"] },
  { key: "conviction", column: "conviction", kind: "enum", label: "Convinced By", options: ["Myself", "Market"] },
  { key: "ratingBefore", column: "rating_before", kind: "rating", label: "Rating Before (/10)" },
  { key: "strength4h", column: "strength_4h", kind: "text", label: "Strength & Momentum 4H" },
  { key: "strength1h", column: "strength_1h", kind: "text", label: "Strength & Momentum 1H" },
  { key: "strength5m", column: "strength_5m", kind: "text", label: "Strength & Momentum 5m" },
  { key: "volume4h", column: "volume_4h", kind: "text", label: "Volume 4H" },
  { key: "volume1h", column: "volume_1h", kind: "text", label: "Volume 1H" },
  { key: "volume5m", column: "volume_5m", kind: "text", label: "Volume 5m" },
  { key: "slPlacement", column: "sl_placement", kind: "text", label: "SL Placement" },
  { key: "confirmation", column: "confirmation", kind: "text", label: "Confirmation" },
  { key: "extraConfirmation", column: "extra_confirmation", kind: "text", label: "Extra Confirmation?" },
  { key: "zone", column: "zone", kind: "text", label: "Zone" },
  // After the trade
  { key: "exitTime", column: "exit_time", kind: "time", label: "Exit Time" },
  { key: "result", column: "result", kind: "enum", label: "SL/TP/BE", options: ["TP", "SL", "BE"] },
  { key: "rrReached", column: "rr_reached", kind: "number", label: "RR Reached Before SL" },
  { key: "ratingAfter", column: "rating_after", kind: "rating", label: "Rating After (/10)" },
  { key: "priceAction", column: "price_action", kind: "text", label: "Price Action / 1:1 Behaviour" },
  { key: "sweep", column: "sweep", kind: "text", label: "SL/TP Sweep?" },
  // Discipline check
  { key: "panicCut", column: "panic_cut", kind: "text", label: "Panic Cut To Save Running Profit?" },
  { key: "missedCut", column: "missed_cut", kind: "text", label: "Didn't Cut By Rule / Genuine Reason?" },
  { key: "fomoEntry", column: "fomo_entry", kind: "text", label: "Early Entry / FOMO?" },
  { key: "overtrade", column: "overtrade", kind: "bool", label: "Overtrade" },
  { key: "mistake", column: "mistake", kind: "text", label: "What I Did Wrong" },
  { key: "notes", column: "notes", kind: "text", label: "Notes" },
] as const satisfies readonly FieldDef[];

// Compile-time guard: every TradeInput key must have an entry above.
type Missing = Exclude<keyof TradeInput, (typeof TRADE_FIELDS)[number]["key"]>;
const _allFieldsCovered: [Missing] extends [never] ? true : Missing = true;
void _allFieldsCovered;

export const TEXT_FIELD_KEYS = TRADE_FIELDS.filter((f) => f.kind === "text").map((f) => f.key);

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

// A single journaled trade. Free-text fields are optional, so a trade can be
// saved before entry (setup + rating before) and completed after it closes.
export type Trade = {
  id: string;
  source: "neon" | "mongo";

  // --- Before the trade (the only fields filled when entering) ---
  bias: string | null;
  conviction: "Myself" | "Market" | null; // who convinced you to take the trade
  ratingBefore: number | null; // 1-10, set before entry

  // --- Trade details (completed after the trade) ---
  tradeDate: string; // YYYY-MM-DD, defaults to the day it was logged
  entryTime: string | null; // HH:MM
  direction: "Buy" | "Sell" | null; // required once a result is set
  rr: number | null; // planned R:R
  liquidity: "Internal" | "External" | null;

  // Market read per timeframe
  strength4h: string | null;
  strength1h: string | null;
  strength5m: string | null;
  volume4h: string | null;
  volume1h: string | null;
  volume5m: string | null;

  // Setup
  slPlacement: string | null;
  slSize: string | null; // how big the stop was, in whatever unit you use
  confirmation: string | null;
  extraConfirmation: string | null;
  zone: string | null;
  aPlus: boolean | null; // was this an A+ setup?

  // --- After the trade ---
  exitTime: string | null; // HH:MM
  result: "TP" | "SL" | "BE" | null; // null = outcome not added yet
  rrReached: number | null; // R:R market reached before SL (if any)
  ratingAfter: number | null; // 1-10, set once the trade is done
  priceAction: string | null; // did it hit 1:1, come back to BE, direct 1:2...
  sweep: string | null; // SL/TP just swept? market make Faah?
  afterExit: string | null; // what the market did once you were out

  // Discipline check
  panicCut: string | null; // cut in panic to save running profit, no genuine reason?
  missedCut: string | null; // failed to cut by rule / after a genuine reason?
  fomoEntry: string | null; // early entry, fell prey to FOMO?
  overtrade: boolean | null;
  doubt: boolean | null; // did you have doubt about the trade?
  doubtReason: string | null;
  ruleDeviation: string | null; // special rule used, or a step away from the plan
  mistake: string | null; // What I did wrong: RM/PF/Bias/EX/other
  notes: string | null;

  charts: ChartMeta[]; // chart screenshots, stored separately from the row
  createdAt: string; // ISO
};

export type TradeInput = Omit<Trade, "id" | "source" | "createdAt" | "charts">;

export const CHART_TFS = ["4H", "1H", "15m", "5m"] as const;
export type ChartTf = (typeof CHART_TFS)[number];

export type ChartMeta = {
  id: string;
  tf: ChartTf;
  width: number;
  height: number;
  bytes: number;
};

export type TradeFilters = {
  year?: string;
  month?: string; // 1-12
  week?: string; // ISO week 1-53
  day?: string; // Mon..Sun
  date?: string; // exact YYYY-MM-DD
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  timeFrom?: string; // HH:MM
  timeTo?: string; // HH:MM
  direction?: string;
  result?: string; // TP | SL | BE | Pending
  liquidity?: string;
  conviction?: string;
  overtrade?: string; // Yes | No
  aPlus?: string; // Yes | No
  doubt?: string; // Yes | No
  ratingBeforeMin?: string; // 1-10
  ratingAfterMin?: string; // 1-10
  bias?: string;
  mistake?: string;
  q?: string; // free text search
};

export type DbUsage = {
  configured: boolean;
  usedBytes: number | null;
  limitBytes: number;
  tradeCount: number | null;
  error?: string;
};

export type ChartStorageInfo = {
  backend: "r2" | "mongo" | "none"; // where new charts go
  count: number;
  bytes: number;
  mongo: { count: number; bytes: number };
  r2: { count: number; bytes: number; limitBytes: number } | null; // null when R2 is unused
};

export type StorageInfo = {
  neon: DbUsage;
  mongo: DbUsage;
  charts: ChartStorageInfo | null; // null when MongoDB is not configured
  activeTarget: "neon" | "mongo" | "none";
  thresholdBytes: number;
};

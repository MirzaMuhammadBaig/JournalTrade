// A single journaled trade. Every free-text field is optional and unbounded,
// so you can write as much (or as little) as you want per trade.
export type Trade = {
  id: string;
  source: "neon" | "mongo";
  tradeDate: string; // YYYY-MM-DD
  entryTime: string | null; // HH:MM
  exitTime: string | null; // HH:MM
  direction: "Buy" | "Sell";
  result: "TP" | "SL" | "BE";
  liquidity: "Internal" | "External" | null;
  conviction: "Myself" | "Market" | null; // who convinced you to take the trade
  rr: number | null; // planned R:R
  rrReached: number | null; // R:R market reached before SL (if any)
  bias: string | null;
  slPlacement: string | null;
  confirmation: string | null;
  priceAction: string | null; // the long "if market achieved 1:1 ..." column
  sweep: string | null; // SL/TP just sweep? / market make Faah
  extraConfirmation: string | null;
  mistake: string | null; // What I did wrong: RM/PF/Bias/EX/other
  zone: string | null;
  notes: string | null;
  createdAt: string; // ISO
};

export type TradeInput = Omit<Trade, "id" | "source" | "createdAt">;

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
  result?: string;
  liquidity?: string;
  conviction?: string;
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

export type StorageInfo = {
  neon: DbUsage;
  mongo: DbUsage;
  activeTarget: "neon" | "mongo" | "none";
  thresholdBytes: number;
};

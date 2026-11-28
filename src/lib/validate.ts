import type { TradeInput } from "./types";

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function parseTradeInput(body: unknown): TradeInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const tradeDate = str(b.tradeDate);
  if (!tradeDate || !/^\d{4}-\d{2}-\d{2}$/.test(tradeDate)) {
    throw new Error("tradeDate must be YYYY-MM-DD");
  }
  const direction = str(b.direction);
  if (direction !== "Buy" && direction !== "Sell") {
    throw new Error("direction must be Buy or Sell");
  }
  const result = str(b.result);
  if (!result || !["TP", "SL", "BE"].includes(result)) {
    throw new Error("result must be TP, SL or BE");
  }
  const liquidity = str(b.liquidity);
  if (liquidity !== null && liquidity !== "Internal" && liquidity !== "External") {
    throw new Error("liquidity must be Internal or External");
  }
  const conviction = str(b.conviction);
  if (conviction !== null && conviction !== "Myself" && conviction !== "Market") {
    throw new Error("conviction must be Myself or Market");
  }
  return {
    tradeDate,
    entryTime: str(b.entryTime),
    exitTime: str(b.exitTime),
    direction,
    result: result as TradeInput["result"],
    liquidity,
    conviction,
    rr: num(b.rr),
    rrReached: num(b.rrReached),
    bias: str(b.bias),
    slPlacement: str(b.slPlacement),
    confirmation: str(b.confirmation),
    priceAction: str(b.priceAction),
    sweep: str(b.sweep),
    extraConfirmation: str(b.extraConfirmation),
    mistake: str(b.mistake),
    zone: str(b.zone),
    notes: str(b.notes),
  };
}

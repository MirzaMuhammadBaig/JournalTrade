import type { Trade } from "./types";

export async function fetchTrades(): Promise<Trade[]> {
  const r = await fetch("/api/trades");
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j.trades as Trade[];
}

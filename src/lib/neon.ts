import { neon } from "@neondatabase/serverless";
import type { Trade, TradeInput } from "./types";

export function neonConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function sql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return neon(process.env.DATABASE_URL);
}

let ensured = false;
export async function ensureNeonSchema() {
  if (ensured) return;
  const q = sql();
  await q`
    CREATE TABLE IF NOT EXISTS trades (
      id                 TEXT PRIMARY KEY,
      trade_date         DATE NOT NULL,
      entry_time         TEXT,
      exit_time          TEXT,
      direction          TEXT NOT NULL,
      result             TEXT NOT NULL,
      liquidity          TEXT,
      conviction         TEXT,
      rr                 REAL,
      rr_reached         REAL,
      bias               TEXT,
      sl_placement       TEXT,
      confirmation       TEXT,
      price_action       TEXT,
      sweep              TEXT,
      extra_confirmation TEXT,
      mistake            TEXT,
      zone               TEXT,
      notes              TEXT,
      created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await q`CREATE INDEX IF NOT EXISTS trades_date_idx ON trades (trade_date)`;
  // Columns added after the first release (safe to re-run on existing tables).
  await q`ALTER TABLE trades ADD COLUMN IF NOT EXISTS liquidity TEXT`;
  await q`ALTER TABLE trades ADD COLUMN IF NOT EXISTS conviction TEXT`;
  ensured = true;
}

type Row = Record<string, unknown>;

function rowToTrade(r: Row): Trade {
  // The driver parses a DATE as local midnight; format with local getters so the
  // calendar day never shifts (toISOString would move it back a day east of UTC).
  const d = r.trade_date;
  const p = (n: number) => String(n).padStart(2, "0");
  const tradeDate =
    d instanceof Date
      ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
      : String(d).slice(0, 10);
  const c = r.created_at;
  return {
    id: String(r.id),
    source: "neon",
    tradeDate,
    entryTime: (r.entry_time as string) ?? null,
    exitTime: (r.exit_time as string) ?? null,
    direction: r.direction as Trade["direction"],
    result: r.result as Trade["result"],
    liquidity: (r.liquidity as Trade["liquidity"]) ?? null,
    conviction: (r.conviction as Trade["conviction"]) ?? null,
    rr: r.rr == null ? null : Number(r.rr),
    rrReached: r.rr_reached == null ? null : Number(r.rr_reached),
    bias: (r.bias as string) ?? null,
    slPlacement: (r.sl_placement as string) ?? null,
    confirmation: (r.confirmation as string) ?? null,
    priceAction: (r.price_action as string) ?? null,
    sweep: (r.sweep as string) ?? null,
    extraConfirmation: (r.extra_confirmation as string) ?? null,
    mistake: (r.mistake as string) ?? null,
    zone: (r.zone as string) ?? null,
    notes: (r.notes as string) ?? null,
    createdAt: c instanceof Date ? c.toISOString() : String(c),
  };
}

export async function neonListTrades(): Promise<Trade[]> {
  await ensureNeonSchema();
  const rows = (await sql()`
    SELECT * FROM trades ORDER BY trade_date DESC, entry_time DESC, created_at DESC`) as Row[];
  return rows.map(rowToTrade);
}

export async function neonInsertTrade(id: string, t: TradeInput): Promise<Trade> {
  await ensureNeonSchema();
  const rows = (await sql()`
    INSERT INTO trades (id, trade_date, entry_time, exit_time, direction, result, liquidity, conviction, rr, rr_reached,
      bias, sl_placement, confirmation, price_action, sweep, extra_confirmation, mistake, zone, notes)
    VALUES (${id}, ${t.tradeDate}, ${t.entryTime}, ${t.exitTime}, ${t.direction}, ${t.result}, ${t.liquidity}, ${t.conviction}, ${t.rr}, ${t.rrReached},
      ${t.bias}, ${t.slPlacement}, ${t.confirmation}, ${t.priceAction}, ${t.sweep}, ${t.extraConfirmation}, ${t.mistake}, ${t.zone}, ${t.notes})
    RETURNING *`) as Row[];
  return rowToTrade(rows[0]);
}

export async function neonUpdateTrade(id: string, t: TradeInput): Promise<Trade | null> {
  await ensureNeonSchema();
  const rows = (await sql()`
    UPDATE trades SET trade_date=${t.tradeDate}, entry_time=${t.entryTime}, exit_time=${t.exitTime},
      direction=${t.direction}, result=${t.result}, liquidity=${t.liquidity}, conviction=${t.conviction}, rr=${t.rr}, rr_reached=${t.rrReached}, bias=${t.bias},
      sl_placement=${t.slPlacement}, confirmation=${t.confirmation}, price_action=${t.priceAction},
      sweep=${t.sweep}, extra_confirmation=${t.extraConfirmation}, mistake=${t.mistake}, zone=${t.zone}, notes=${t.notes}
    WHERE id=${id} RETURNING *`) as Row[];
  return rows[0] ? rowToTrade(rows[0]) : null;
}

export async function neonDeleteTrade(id: string): Promise<boolean> {
  await ensureNeonSchema();
  const rows = (await sql()`DELETE FROM trades WHERE id=${id} RETURNING id`) as Row[];
  return rows.length > 0;
}

/** Database size in bytes as Postgres reports it, plus trade count. */
export async function neonUsage(): Promise<{ usedBytes: number; tradeCount: number }> {
  await ensureNeonSchema();
  const rows = (await sql()`
    SELECT pg_database_size(current_database())::bigint AS size,
           (SELECT count(*) FROM trades)::int AS n`) as Row[];
  return { usedBytes: Number(rows[0].size), tradeCount: Number(rows[0].n) };
}

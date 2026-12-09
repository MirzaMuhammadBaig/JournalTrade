import { neon } from "@neondatabase/serverless";
import { SQL_TYPE, TRADE_FIELDS } from "./fields";
import type { Trade, TradeInput } from "./types";

export function neonConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function sql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return neon(process.env.DATABASE_URL);
}

// Column names come from the fixed field registry, never from user input.
const COLUMNS = TRADE_FIELDS.map((f) => f.column);

let ensured: Promise<void> | null = null;

/**
 * Creates the table on first use and adds any column the registry has that the
 * table lacks, so new fields need no manual migration. All statements go in one
 * HTTP round trip, once per warm server instance.
 */
export function ensureNeonSchema(): Promise<void> {
  if (!ensured) {
    const q = sql();
    const addColumns = TRADE_FIELDS.filter((f) => f.column !== "trade_date" && f.column !== "direction")
      .map((f) => `ADD COLUMN IF NOT EXISTS ${f.column} ${SQL_TYPE[f.kind]}`)
      .join(", ");
    ensured = q
      .transaction([
        q.query(`CREATE TABLE IF NOT EXISTS trades (
          id          TEXT PRIMARY KEY,
          trade_date  DATE NOT NULL,
          direction   TEXT,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`),
        q.query(`CREATE INDEX IF NOT EXISTS trades_date_idx ON trades (trade_date)`),
        q.query(`ALTER TABLE trades ${addColumns}`),
        // Result and direction became optional so a trade can be logged before entry
        // (bias, conviction, rating) and completed after it closes.
        q.query(`ALTER TABLE trades ALTER COLUMN result DROP NOT NULL`),
        q.query(`ALTER TABLE trades ALTER COLUMN direction DROP NOT NULL`),
      ])
      .then(() => undefined)
      .catch((e) => {
        ensured = null; // retry on the next request
        throw e;
      });
  }
  return ensured;
}

type Row = Record<string, unknown>;

const pad = (n: number) => String(n).padStart(2, "0");

function rowToTrade(r: Row): Trade {
  const t: Record<string, unknown> = {};
  for (const f of TRADE_FIELDS) {
    const v = r[f.column];
    if (v == null) {
      t[f.key] = null;
      continue;
    }
    switch (f.kind) {
      case "date":
        // The driver parses a DATE as local midnight; format with local getters so the
        // calendar day never shifts (toISOString would move it back a day east of UTC).
        t[f.key] = v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` : String(v).slice(0, 10);
        break;
      case "number":
      case "rating":
        t[f.key] = Number(v);
        break;
      case "bool":
        t[f.key] = Boolean(v);
        break;
      default:
        t[f.key] = String(v);
    }
  }
  const c = r.created_at;
  return {
    ...(t as TradeInput),
    id: String(r.id),
    source: "neon",
    charts: [],
    createdAt: c instanceof Date ? c.toISOString() : String(c),
  };
}

const values = (t: TradeInput) => TRADE_FIELDS.map((f) => t[f.key]);

export async function neonListTrades(): Promise<Trade[]> {
  await ensureNeonSchema();
  const rows = (await sql().query(
    `SELECT * FROM trades ORDER BY trade_date DESC, entry_time DESC NULLS LAST, created_at DESC`,
  )) as Row[];
  return rows.map(rowToTrade);
}

export async function neonGetTrade(id: string): Promise<Trade | null> {
  await ensureNeonSchema();
  const rows = (await sql().query(`SELECT * FROM trades WHERE id = $1`, [id])) as Row[];
  return rows[0] ? rowToTrade(rows[0]) : null;
}

export async function neonInsertTrade(id: string, t: TradeInput): Promise<Trade> {
  await ensureNeonSchema();
  const placeholders = COLUMNS.map((_, i) => `$${i + 2}`).join(", ");
  const rows = (await sql().query(
    `INSERT INTO trades (id, ${COLUMNS.join(", ")}) VALUES ($1, ${placeholders}) RETURNING *`,
    [id, ...values(t)],
  )) as Row[];
  return rowToTrade(rows[0]);
}

export async function neonUpdateTrade(id: string, t: TradeInput): Promise<Trade | null> {
  await ensureNeonSchema();
  const assignments = COLUMNS.map((c, i) => `${c} = $${i + 2}`).join(", ");
  const rows = (await sql().query(
    `UPDATE trades SET ${assignments} WHERE id = $1 RETURNING *`,
    [id, ...values(t)],
  )) as Row[];
  return rows[0] ? rowToTrade(rows[0]) : null;
}

export async function neonDeleteTrade(id: string): Promise<boolean> {
  await ensureNeonSchema();
  const rows = (await sql().query(`DELETE FROM trades WHERE id = $1 RETURNING id`, [id])) as Row[];
  return rows.length > 0;
}

/** Database size in bytes as Postgres reports it, plus trade count. */
export async function neonUsage(): Promise<{ usedBytes: number; tradeCount: number }> {
  await ensureNeonSchema();
  const rows = (await sql().query(
    `SELECT pg_database_size(current_database())::bigint AS size, (SELECT count(*) FROM trades)::int AS n`,
  )) as Row[];
  return { usedBytes: Number(rows[0].size), tradeCount: Number(rows[0].n) };
}

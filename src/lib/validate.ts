import { MAX_TEXT_LENGTH, TRADE_FIELDS } from "./fields";
import type { TradeInput } from "./types";

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

/** Validates and normalises a request body into a TradeInput, driven by the field registry. */
export function parseTradeInput(body: unknown): TradeInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  for (const f of TRADE_FIELDS) {
    const raw = b[f.key];
    let value: unknown = null;

    switch (f.kind) {
      case "date": {
        const s = str(raw);
        if (s !== null && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`${f.key} must be YYYY-MM-DD`);
        value = s;
        break;
      }
      case "time": {
        const s = str(raw);
        if (s !== null && !/^\d{2}:\d{2}$/.test(s)) throw new Error(`${f.key} must be HH:MM`);
        value = s;
        break;
      }
      case "enum": {
        const s = str(raw);
        const options: readonly string[] = f.options;
        if (s !== null && !options.includes(s)) {
          throw new Error(`${f.key} must be ${options.join(", ")}`);
        }
        value = s;
        break;
      }
      case "number": {
        if (raw == null || raw === "") break;
        const n = Number(raw);
        if (!Number.isFinite(n)) throw new Error(`${f.key} must be a number`);
        value = n;
        break;
      }
      case "rating": {
        if (raw == null || raw === "") break;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 1 || n > 10) throw new Error(`${f.key} must be a whole number from 1 to 10`);
        value = n;
        break;
      }
      case "bool": {
        if (raw === true || raw === "true" || raw === "Yes" || raw === "yes") value = true;
        else if (raw === false || raw === "false" || raw === "No" || raw === "no") value = false;
        else if (raw == null || raw === "") value = null;
        else throw new Error(`${f.key} must be yes or no`);
        break;
      }
      case "text": {
        const s = str(raw);
        if (s !== null && s.length > MAX_TEXT_LENGTH) {
          throw new Error(`${f.label} is too long (max ${MAX_TEXT_LENGTH.toLocaleString()} characters)`);
        }
        value = s;
        break;
      }
    }

    if ("required" in f && f.required && value === null) throw new Error(`${f.key} is required`);
    out[f.key] = value;
  }

  // One spelling per pair, so filters and stats group correctly: "eur/usd" -> "EURUSD".
  if (typeof out.pair === "string") {
    const p = out.pair.toUpperCase().replace(/[\s/._-]+/g, "");
    if (p.length > 20) throw new Error("Pair looks too long (e.g. EURUSD, XAUUSD)");
    out.pair = p || null;
  }

  // A trade can be logged before entry with just bias, conviction and rating,
  // but a finished trade must say which way it went.
  if (out.result !== null && out.direction === null) {
    throw new Error("Pick Buy or Sell before adding the result");
  }

  return out as TradeInput;
}

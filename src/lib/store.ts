// Routing layer: Neon is primary. Once Neon's reported size crosses the
// threshold, new trades go to MongoDB. Reads always merge both sources.
// Chart screenshots go to Cloudflare R2 when configured, otherwise MongoDB (see charts.ts).
import { randomUUID } from "crypto";
import * as neon from "./neon";
import * as mongo from "./mongo";
import { chartStorageStats, removeChartsForTrade } from "./charts";
import { CHART_TFS, type StorageInfo, type Trade, type TradeInput } from "./types";

const MB = 1024 * 1024;
// Neon free plan: 0.5 GB per project. Start overflowing at ~90% by default.
export const NEON_LIMIT_BYTES = Number(process.env.NEON_LIMIT_MB || 512) * MB;
export const NEON_THRESHOLD_BYTES = Number(process.env.NEON_OVERFLOW_MB || 460) * MB;
// MongoDB Atlas free tier (M0): 512 MB.
export const MONGO_LIMIT_BYTES = Number(process.env.MONGO_LIMIT_MB || 512) * MB;

let cachedNeonUsage: { at: number; usedBytes: number } | null = null;

async function neonUsedBytes(): Promise<number | null> {
  if (!neon.neonConfigured()) return null;
  // pg_database_size is cheap, but avoid hitting it on every single insert.
  if (cachedNeonUsage && Date.now() - cachedNeonUsage.at < 60_000) {
    return cachedNeonUsage.usedBytes;
  }
  try {
    const { usedBytes } = await neon.neonUsage();
    cachedNeonUsage = { at: Date.now(), usedBytes };
    return usedBytes;
  } catch {
    return null;
  }
}

export async function pickWriteTarget(): Promise<"neon" | "mongo"> {
  const n = neon.neonConfigured();
  const m = mongo.mongoConfigured();
  if (n && !m) return "neon";
  if (!n && m) return "mongo";
  if (!n && !m) {
    throw new Error("No database configured. Set DATABASE_URL (Neon) and/or MONGODB_URI.");
  }
  const used = await neonUsedBytes();
  if (used === null) return "mongo"; // Neon unreachable -> fall over to Mongo
  return used >= NEON_THRESHOLD_BYTES ? "mongo" : "neon";
}

const tfOrder = (tf: string) => CHART_TFS.indexOf(tf as (typeof CHART_TFS)[number]);

/** Adds chart metadata to trades. A chart lookup failure never breaks the trade list. */
async function withCharts(list: Trade[]): Promise<Trade[]> {
  if (!mongo.mongoConfigured() || list.length === 0) return list;
  try {
    const map = await mongo.chartMetaForTrades(list.map((t) => t.id));
    return list.map((t) => ({
      ...t,
      charts: (map.get(t.id) ?? []).sort((a, b) => tfOrder(a.tf) - tfOrder(b.tf)),
    }));
  } catch {
    return list;
  }
}

export async function listTrades(): Promise<Trade[]> {
  const parts = await Promise.all([
    neon.neonConfigured() ? neon.neonListTrades() : Promise.resolve([]),
    mongo.mongoConfigured() ? mongo.mongoListTrades() : Promise.resolve([]),
  ]);
  const merged = parts
    .flat()
    .sort(
      (a, b) =>
        b.tradeDate.localeCompare(a.tradeDate) ||
        (b.entryTime ?? "").localeCompare(a.entryTime ?? "") ||
        b.createdAt.localeCompare(a.createdAt),
    );
  return withCharts(merged);
}

export async function getTrade(id: string, source: Trade["source"]): Promise<Trade | null> {
  const t = source === "neon" ? await neon.neonGetTrade(id) : await mongo.mongoGetTrade(id);
  return t ? (await withCharts([t]))[0] : null;
}

export async function createTrade(input: TradeInput): Promise<Trade> {
  const target = await pickWriteTarget();
  const id = randomUUID();
  return target === "neon" ? neon.neonInsertTrade(id, input) : mongo.mongoInsertTrade(id, input);
}

export async function updateTrade(id: string, source: Trade["source"], input: TradeInput) {
  const t = source === "neon" ? await neon.neonUpdateTrade(id, input) : await mongo.mongoUpdateTrade(id, input);
  return t ? (await withCharts([t]))[0] : null;
}

export async function deleteTrade(id: string, source: Trade["source"]) {
  const ok = source === "neon" ? await neon.neonDeleteTrade(id) : await mongo.mongoDeleteTrade(id);
  if (ok && mongo.mongoConfigured()) {
    // Remove the trade's screenshots too (records and R2 objects), so nothing is orphaned.
    await removeChartsForTrade(id).catch(() => {});
  }
  return ok;
}

export async function storageInfo(): Promise<StorageInfo> {
  const info: StorageInfo = {
    neon: { configured: neon.neonConfigured(), usedBytes: null, limitBytes: NEON_LIMIT_BYTES, tradeCount: null },
    mongo: { configured: mongo.mongoConfigured(), usedBytes: null, limitBytes: MONGO_LIMIT_BYTES, tradeCount: null },
    charts: null,
    activeTarget: "none",
    thresholdBytes: NEON_THRESHOLD_BYTES,
  };
  await Promise.all([
    (async () => {
      if (!info.neon.configured) return;
      try {
        const u = await neon.neonUsage();
        info.neon.usedBytes = u.usedBytes;
        info.neon.tradeCount = u.tradeCount;
        cachedNeonUsage = { at: Date.now(), usedBytes: u.usedBytes };
      } catch (e) {
        info.neon.error = e instanceof Error ? e.message : String(e);
      }
    })(),
    (async () => {
      if (!info.mongo.configured) return;
      try {
        const [u, c] = await Promise.all([mongo.mongoUsage(), chartStorageStats()]);
        info.mongo.usedBytes = u.usedBytes;
        info.mongo.tradeCount = u.tradeCount;
        info.charts = c;
      } catch (e) {
        info.mongo.error = e instanceof Error ? e.message : String(e);
      }
    })(),
  ]);
  try {
    info.activeTarget = await pickWriteTarget();
  } catch {
    info.activeTarget = "none";
  }
  return info;
}

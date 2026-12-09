import { Binary, MongoClient, type Db } from "mongodb";
import { TRADE_FIELDS } from "./fields";
import type { ChartMeta, ChartTf, Trade, TradeInput } from "./types";

export function mongoConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

// Cache the client and index setup across hot reloads and warm serverless invocations.
const g = globalThis as unknown as {
  _mongoClient?: Promise<MongoClient>;
  _mongoIndexes?: Promise<void>;
};

async function db(): Promise<Db> {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
  if (!g._mongoClient) {
    g._mongoClient = new MongoClient(process.env.MONGODB_URI).connect().catch((e) => {
      g._mongoClient = undefined; // allow a retry after a failed connect
      throw e;
    });
  }
  const client = await g._mongoClient;
  const d = client.db(process.env.MONGODB_DB || "trade_journal");
  if (!g._mongoIndexes) {
    g._mongoIndexes = Promise.all([
      d.collection("trades").createIndex({ tradeDate: -1 }),
      d.collection("charts").createIndex({ tradeId: 1, tf: 1 }),
    ])
      .then(() => undefined)
      .catch((e) => {
        g._mongoIndexes = undefined;
        throw e;
      });
  }
  await g._mongoIndexes;
  return d;
}

// ---------------------------------------------------------------- trades

type TradeDoc = TradeInput & { _id: string; createdAt: Date };

/** Fills fields missing from older documents with null, so every trade has the same shape. */
function docToTrade(d: TradeDoc): Trade {
  const t: Record<string, unknown> = {};
  for (const f of TRADE_FIELDS) t[f.key] = (d as Record<string, unknown>)[f.key] ?? null;
  return {
    ...(t as TradeInput),
    id: d._id,
    source: "mongo",
    charts: [],
    createdAt: d.createdAt.toISOString(),
  };
}

async function trades() {
  return (await db()).collection<TradeDoc>("trades");
}

export async function mongoListTrades(): Promise<Trade[]> {
  const docs = await (await trades()).find({}).sort({ tradeDate: -1, entryTime: -1, createdAt: -1 }).toArray();
  return docs.map(docToTrade);
}

export async function mongoGetTrade(id: string): Promise<Trade | null> {
  const doc = await (await trades()).findOne({ _id: id });
  return doc ? docToTrade(doc) : null;
}

export async function mongoInsertTrade(id: string, t: TradeInput): Promise<Trade> {
  const doc: TradeDoc = { _id: id, createdAt: new Date(), ...t };
  await (await trades()).insertOne(doc);
  return docToTrade(doc);
}

export async function mongoUpdateTrade(id: string, t: TradeInput): Promise<Trade | null> {
  const r = await (await trades()).findOneAndUpdate({ _id: id }, { $set: t }, { returnDocument: "after" });
  return r ? docToTrade(r) : null;
}

export async function mongoDeleteTrade(id: string): Promise<boolean> {
  const r = await (await trades()).deleteOne({ _id: id });
  return r.deletedCount > 0;
}

/**
 * Storage used across the whole cluster (the Atlas free-tier limit is per
 * cluster, not per database), plus the trade count in our own database.
 * Falls back to just our database if the user cannot list databases.
 */
export async function mongoUsage(): Promise<{ usedBytes: number; tradeCount: number }> {
  const d = await db();
  const tradeCount = await d.collection("trades").countDocuments();
  try {
    const { databases } = await d.admin().listDatabases();
    const usedBytes = databases.reduce((sum, x) => sum + Number(x.sizeOnDisk ?? 0), 0);
    return { usedBytes, tradeCount };
  } catch {
    const stats = await d.stats();
    const usedBytes = Number(stats.storageSize ?? 0) + Number(stats.indexSize ?? 0);
    return { usedBytes, tradeCount };
  }
}

// ---------------------------------------------------------------- charts
// One record per chart screenshot, keyed by trade id, so trade rows stay small
// and lists stay fast. With Cloudflare R2 configured the image bytes live in R2
// and the record holds their object keys; otherwise the bytes are stored inline.

export type ChartStorage = "mongo" | "r2";

export type ChartRecord = {
  _id: string;
  tradeId: string;
  tf: ChartTf;
  storage?: ChartStorage; // missing on records created before R2 support = "mongo"
  mime: string;
  thumbMime: string;
  key?: string; // R2 object keys
  thumbKey?: string;
  data?: Binary; // inline bytes (MongoDB storage only)
  thumb?: Binary;
  fullBytes?: number;
  thumbBytes?: number;
  width: number;
  height: number;
  bytes: number; // full + thumbnail size
  createdAt: Date;
};

async function charts() {
  return (await db()).collection<ChartRecord>("charts");
}

const WITHOUT_BYTES = { data: 0, thumb: 0 } as const;
const META_PROJECTION = { _id: 1, tradeId: 1, tf: 1, width: 1, height: 1, bytes: 1 } as const;

export const toMeta = (d: Pick<ChartRecord, "_id" | "tf" | "width" | "height" | "bytes">): ChartMeta => ({
  id: d._id,
  tf: d.tf,
  width: d.width,
  height: d.height,
  bytes: d.bytes,
});

/** Chart metadata (no image bytes) for many trades at once. */
export async function chartMetaForTrades(tradeIds: string[]): Promise<Map<string, ChartMeta[]>> {
  const map = new Map<string, ChartMeta[]>();
  if (tradeIds.length === 0) return map;
  const docs = await (await charts())
    .find({ tradeId: { $in: tradeIds } }, { projection: META_PROJECTION })
    .toArray();
  for (const d of docs) {
    const list = map.get(d.tradeId) ?? [];
    list.push(toMeta(d));
    map.set(d.tradeId, list);
  }
  return map;
}

export async function getChartRecord(id: string): Promise<ChartRecord | null> {
  return (await charts()).findOne({ _id: id }, { projection: WITHOUT_BYTES });
}

export async function getInlineImage(id: string, size: "full" | "thumb"): Promise<{ mime: string; data: Uint8Array } | null> {
  const field = size === "thumb" ? { thumb: 1, thumbMime: 1 } : { data: 1, mime: 1 };
  const d = await (await charts()).findOne({ _id: id }, { projection: field });
  const bin = size === "thumb" ? d?.thumb : d?.data;
  if (!d || !bin) return null;
  return { mime: size === "thumb" ? d.thumbMime : d.mime, data: new Uint8Array(bin.buffer) };
}

/**
 * Saves a chart record and removes any older chart for the same trade and timeframe.
 * Inserts first, so a failure never loses the previous chart. Returns the replaced
 * records (without bytes) so the caller can delete their R2 objects.
 */
export async function insertChartRecord(rec: ChartRecord): Promise<ChartRecord[]> {
  const col = await charts();
  await col.insertOne(rec);
  const filter = { tradeId: rec.tradeId, tf: rec.tf, _id: { $ne: rec._id } };
  const replaced = await col.find(filter, { projection: WITHOUT_BYTES }).toArray();
  if (replaced.length) await col.deleteMany({ _id: { $in: replaced.map((r) => r._id) } });
  return replaced;
}

export const inlineBinary = (bytes: Uint8Array) => new Binary(bytes);

export async function removeChartRecord(id: string): Promise<ChartRecord | null> {
  return (await charts()).findOneAndDelete({ _id: id }, { projection: WITHOUT_BYTES });
}

export async function removeChartRecordsForTrade(tradeId: string): Promise<ChartRecord[]> {
  const col = await charts();
  const recs = await col.find({ tradeId }, { projection: WITHOUT_BYTES }).toArray();
  if (recs.length) await col.deleteMany({ tradeId });
  return recs;
}

export async function chartStatsByStorage(): Promise<Record<ChartStorage, { count: number; bytes: number }>> {
  const rows = await (await charts())
    .aggregate<{ _id: ChartStorage; count: number; bytes: number }>([
      { $group: { _id: { $ifNull: ["$storage", "mongo"] }, count: { $sum: 1 }, bytes: { $sum: "$bytes" } } },
    ])
    .toArray();
  const out = { mongo: { count: 0, bytes: 0 }, r2: { count: 0, bytes: 0 } };
  for (const r of rows) out[r._id] = { count: r.count, bytes: r.bytes };
  return out;
}

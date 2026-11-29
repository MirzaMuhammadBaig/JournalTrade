import { MongoClient, type Db } from "mongodb";
import type { Trade, TradeInput } from "./types";

export function mongoConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

// Cache the client across hot reloads and warm serverless invocations.
const g = globalThis as unknown as { _mongoClient?: Promise<MongoClient> };

async function db(): Promise<Db> {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
  if (!g._mongoClient) {
    g._mongoClient = new MongoClient(process.env.MONGODB_URI).connect();
  }
  const client = await g._mongoClient;
  return client.db(process.env.MONGODB_DB || "trade_journal");
}

type Doc = TradeInput & { _id: string; createdAt: Date };

function docToTrade(d: Doc): Trade {
  const { _id, createdAt, ...rest } = d;
  return { id: _id, source: "mongo", createdAt: createdAt.toISOString(), ...rest };
}

async function col() {
  const c = (await db()).collection<Doc>("trades");
  await c.createIndex({ tradeDate: -1 });
  return c;
}

export async function mongoListTrades(): Promise<Trade[]> {
  const docs = await (await col())
    .find({})
    .sort({ tradeDate: -1, entryTime: -1, createdAt: -1 })
    .toArray();
  return docs.map(docToTrade);
}

export async function mongoInsertTrade(id: string, t: TradeInput): Promise<Trade> {
  const doc: Doc = { _id: id, createdAt: new Date(), ...t };
  await (await col()).insertOne(doc);
  return docToTrade(doc);
}

export async function mongoUpdateTrade(id: string, t: TradeInput): Promise<Trade | null> {
  const r = await (await col()).findOneAndUpdate(
    { _id: id },
    { $set: t },
    { returnDocument: "after" },
  );
  return r ? docToTrade(r) : null;
}

export async function mongoDeleteTrade(id: string): Promise<boolean> {
  const r = await (await col()).deleteOne({ _id: id });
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

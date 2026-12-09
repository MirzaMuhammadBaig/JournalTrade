// Chart screenshot storage, independent of where the bytes live.
// - Cloudflare R2 configured: the browser uploads straight to R2 with presigned
//   URLs, and MongoDB keeps a small record (timeframe, size, object keys).
// - Otherwise: bytes are posted to the app and stored inline in MongoDB.
// Reads work for both, so charts saved before R2 was added keep working.
import { randomUUID } from "crypto";
import * as mongo from "./mongo";
import * as r2 from "./r2";
import type { ChartMeta, ChartTf } from "./types";

/** A problem with the client's upload, reported as HTTP 400 rather than 500. */
export class UploadError extends Error {}

export const MAX_FULL_BYTES = 3.5 * 1024 * 1024;
export const MAX_THUMB_BYTES = 400 * 1024;
export const ALLOWED_MIME = new Set(["image/webp", "image/jpeg", "image/png"]);

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

export type ChartBackend = "r2" | "mongo" | "none";

/** Where new charts go. Chart records always need MongoDB. */
export function chartBackend(): ChartBackend {
  if (!mongo.mongoConfigured()) return "none";
  return r2.r2Configured() ? "r2" : "mongo";
}

// Keys are derived on the server from ids it issued, so a client can never point
// a chart record at someone else's object.
const keysFor = (tradeId: string, id: string, mime: string, thumbMime: string) => ({
  key: `charts/${tradeId}/${id}.${EXT[mime]}`,
  thumbKey: `charts/${tradeId}/${id}-thumb.${EXT[thumbMime]}`,
});

async function deleteR2Objects(recs: mongo.ChartRecord[]) {
  const keys = recs.flatMap((r) => (r.storage === "r2" ? [r.key, r.thumbKey].filter((k): k is string => !!k) : []));
  if (keys.length && r2.r2Configured()) await r2.deleteObjects(keys).catch(() => {});
}

/** Step 1 of a direct upload: issue an id and two presigned PUT URLs. */
export async function createUpload(tradeId: string, mime: string, thumbMime: string) {
  const id = randomUUID();
  const { key, thumbKey } = keysFor(tradeId, id, mime, thumbMime);
  const [uploadUrl, thumbUploadUrl] = await Promise.all([r2.presignPut(key, mime), r2.presignPut(thumbKey, thumbMime)]);
  return { id, uploadUrl, thumbUploadUrl };
}

/** Step 2: confirm both objects arrived with the right type and size, then record the chart. */
export async function completeUpload(c: {
  id: string;
  tradeId: string;
  tf: ChartTf;
  mime: string;
  thumbMime: string;
  width: number;
  height: number;
}): Promise<ChartMeta> {
  const { key, thumbKey } = keysFor(c.tradeId, c.id, c.mime, c.thumbMime);
  const [full, thumb] = await Promise.all([r2.headObject(key), r2.headObject(thumbKey)]);
  const problem = !full || !thumb
    ? "Upload not found in storage. Please try again."
    : full.size > MAX_FULL_BYTES || thumb.size > MAX_THUMB_BYTES
      ? "Chart image is too large"
      : full.contentType !== c.mime || thumb.contentType !== c.thumbMime
        ? "Uploaded file type does not match"
        : null;
  if (problem) {
    await r2.deleteObjects([key, thumbKey]).catch(() => {});
    throw new UploadError(problem);
  }
  const rec: mongo.ChartRecord = {
    _id: c.id,
    tradeId: c.tradeId,
    tf: c.tf,
    storage: "r2",
    mime: c.mime,
    thumbMime: c.thumbMime,
    key,
    thumbKey,
    fullBytes: full!.size,
    thumbBytes: thumb!.size,
    width: c.width,
    height: c.height,
    bytes: full!.size + thumb!.size,
    createdAt: new Date(),
  };
  await deleteR2Objects(await mongo.insertChartRecord(rec));
  return mongo.toMeta(rec);
}

/**
 * Upload that passes through the app. With R2 configured the server writes the
 * objects to R2 itself (used when the browser cannot reach R2, e.g. a network
 * that blocks it); without R2 the bytes are stored inside the MongoDB record.
 */
export async function storeViaServer(c: {
  tradeId: string;
  tf: ChartTf;
  mime: string;
  data: Uint8Array;
  thumbMime: string;
  thumb: Uint8Array;
  width: number;
  height: number;
}): Promise<ChartMeta> {
  const id = randomUUID();
  const base = {
    _id: id,
    tradeId: c.tradeId,
    tf: c.tf,
    mime: c.mime,
    thumbMime: c.thumbMime,
    fullBytes: c.data.byteLength,
    thumbBytes: c.thumb.byteLength,
    width: c.width,
    height: c.height,
    bytes: c.data.byteLength + c.thumb.byteLength,
    createdAt: new Date(),
  };
  let rec: mongo.ChartRecord;
  if (r2.r2Configured()) {
    const { key, thumbKey } = keysFor(c.tradeId, id, c.mime, c.thumbMime);
    try {
      await Promise.all([r2.putObject(key, c.data, c.mime), r2.putObject(thumbKey, c.thumb, c.thumbMime)]);
    } catch (e) {
      const detail = e instanceof Error ? e.message.split("\n")[0] : String(e);
      throw new Error(`Could not save to Cloudflare R2. Check the R2_* settings and API token (${detail})`);
    }
    rec = { ...base, storage: "r2", key, thumbKey };
  } else {
    rec = { ...base, storage: "mongo", data: mongo.inlineBinary(c.data), thumb: mongo.inlineBinary(c.thumb) };
  }
  await deleteR2Objects(await mongo.insertChartRecord(rec));
  return mongo.toMeta(rec);
}

/** The image body for GET /api/charts/:id, from whichever store holds it. */
export async function readChart(
  id: string,
  size: "full" | "thumb",
): Promise<{ body: BodyInit; mime: string; length?: number } | null> {
  const rec = await mongo.getChartRecord(id);
  if (!rec) return null;
  const mime = size === "thumb" ? rec.thumbMime : rec.mime;
  if (rec.storage === "r2") {
    const key = size === "thumb" ? rec.thumbKey : rec.key;
    const stream = key ? await r2.getObjectStream(key) : null;
    if (!stream) return null;
    return { body: stream, mime, length: size === "thumb" ? rec.thumbBytes : rec.fullBytes };
  }
  const img = await mongo.getInlineImage(id, size);
  if (!img) return null;
  return { body: new Blob([img.data as BlobPart], { type: img.mime }), mime: img.mime, length: img.data.byteLength };
}

export async function removeChart(id: string): Promise<boolean> {
  const rec = await mongo.removeChartRecord(id);
  if (!rec) return false;
  await deleteR2Objects([rec]);
  return true;
}

export async function removeChartsForTrade(tradeId: string): Promise<void> {
  await deleteR2Objects(await mongo.removeChartRecordsForTrade(tradeId));
}

export async function chartStorageStats() {
  const by = await mongo.chartStatsByStorage();
  return {
    backend: chartBackend(),
    count: by.mongo.count + by.r2.count,
    bytes: by.mongo.bytes + by.r2.bytes,
    mongo: by.mongo,
    r2: r2.r2Configured() || by.r2.count ? { ...by.r2, limitBytes: r2.R2_LIMIT_BYTES } : null,
  };
}


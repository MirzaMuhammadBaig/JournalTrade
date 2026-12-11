import type { ChartMeta, ChartTf, Trade } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    // Session ended (expired, or password changed): go to login and come back here afterwards.
    window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error || res.statusText);
  return j as T;
}

export async function fetchTrades(): Promise<Trade[]> {
  return (await json<{ trades: Trade[] }>(await fetch("/api/trades"))).trades;
}

export async function fetchTrade(id: string, source: Trade["source"]): Promise<Trade> {
  return (await json<{ trade: Trade }>(await fetch(`/api/trades/${id}?source=${source}`))).trade;
}

export async function deleteTradeRequest(t: Trade): Promise<void> {
  await json(await fetch(`/api/trades/${t.id}?source=${t.source}`, { method: "DELETE" }));
}

type ImagePair = { full: Blob; thumb: Blob; width: number; height: number };

/** Thrown when the browser cannot reach storage at all (blocked network, or a CORS rule missing). */
class StorageUnreachable extends Error {}

/** Set after a direct upload fails to connect, so later charts in this visit go through the app straight away. */
let directUploadBlocked = false;

/** PUT one file straight to object storage with a presigned URL. */
async function putToStorage(url: string, blob: Blob) {
  let res: Response;
  try {
    res = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": blob.type } });
  } catch {
    throw new StorageUnreachable();
  }
  if (!res.ok) throw new Error(`Chart storage rejected the upload (${res.status}).`);
}

/**
 * Uploads a chart. With Cloudflare R2 configured the browser first tries sending
 * the image straight to R2 (presign, PUT, confirm). If R2 cannot be reached from
 * this network, or R2 is not configured, the image is posted to the app instead,
 * which stores it in R2 or MongoDB itself.
 */
export async function uploadChart(tradeId: string, tf: ChartTf, img: ImagePair): Promise<ChartMeta> {
  if (directUploadBlocked) return uploadInline(tradeId, tf, img);
  const pre = await fetch("/api/charts/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tradeId, mime: img.full.type, thumbMime: img.thumb.type }),
  });
  if (pre.status === 501) return uploadInline(tradeId, tf, img);
  const { id, uploadUrl, thumbUploadUrl } = await json<{ id: string; uploadUrl: string; thumbUploadUrl: string }>(pre);
  try {
    // Full image first: if storage is unreachable this fails before anything is written.
    await putToStorage(uploadUrl, img.full);
    await putToStorage(thumbUploadUrl, img.thumb);
  } catch (e) {
    if (!(e instanceof StorageUnreachable)) throw e;
    directUploadBlocked = true;
    return uploadInline(tradeId, tf, img);
  }
  const done = await fetch("/api/charts/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, tradeId, tf, mime: img.full.type, thumbMime: img.thumb.type, width: img.width, height: img.height }),
  });
  return (await json<{ chart: ChartMeta }>(done)).chart;
}

async function uploadInline(tradeId: string, tf: ChartTf, img: ImagePair): Promise<ChartMeta> {
  const fd = new FormData();
  fd.set("tradeId", tradeId);
  fd.set("tf", tf);
  fd.set("width", String(img.width));
  fd.set("height", String(img.height));
  fd.set("file", img.full, `${tf}.${img.full.type.split("/")[1] ?? "img"}`);
  fd.set("thumb", img.thumb, `${tf}-thumb.${img.thumb.type.split("/")[1] ?? "img"}`);
  return (await json<{ chart: ChartMeta }>(await fetch("/api/charts", { method: "POST", body: fd }))).chart;
}

export async function deleteChartRequest(id: string): Promise<void> {
  await json(await fetch(`/api/charts/${id}`, { method: "DELETE" }));
}

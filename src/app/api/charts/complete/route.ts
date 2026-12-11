import { NextRequest } from "next/server";
import { ALLOWED_MIME, UploadError, chartBackend, completeUpload } from "@/lib/charts";
import { CHART_TFS, type ChartTf } from "@/lib/types";
import { requireAuth } from "@/lib/require-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (message: string, status: number) => Response.json({ error: message }, { status });

// POST /api/charts/complete  { id, tradeId, tf, mime, thumbMime, width, height }
// Called after both direct uploads finish. Verifies the objects in R2, then
// records the chart and replaces any older chart for that trade and timeframe.
export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  if (chartBackend() !== "r2") return fail("Direct upload is not configured", 501);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return fail("Expected JSON", 400);
  }
  const id = String(b.id ?? "");
  const tradeId = String(b.tradeId ?? "");
  const tf = String(b.tf ?? "") as ChartTf;
  const mime = String(b.mime ?? "");
  const thumbMime = String(b.thumbMime ?? "");
  const width = Number(b.width);
  const height = Number(b.height);

  if (!UUID.test(id) || !UUID.test(tradeId)) return fail("id or tradeId is invalid", 400);
  if (!CHART_TFS.includes(tf)) return fail(`tf must be one of ${CHART_TFS.join(", ")}`, 400);
  if (!ALLOWED_MIME.has(mime) || !ALLOWED_MIME.has(thumbMime)) return fail("Images must be WebP, JPEG or PNG", 415);
  if (!(width > 0 && height > 0 && width <= 10000 && height <= 10000)) return fail("width and height are invalid", 400);

  try {
    const chart = await completeUpload({ id, tradeId, tf, mime, thumbMime, width: Math.round(width), height: Math.round(height) });
    return Response.json({ chart }, { status: 201 });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), e instanceof UploadError ? 400 : 500);
  }
}

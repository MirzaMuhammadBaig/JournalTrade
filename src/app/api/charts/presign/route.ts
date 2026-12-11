import { NextRequest } from "next/server";
import { ALLOWED_MIME, chartBackend, createUpload } from "@/lib/charts";
import { requireAuth } from "@/lib/require-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (message: string, status: number) => Response.json({ error: message }, { status });

// POST /api/charts/presign  { tradeId, mime, thumbMime }
// Returns a chart id and two short-lived URLs the browser PUTs the image and
// thumbnail to, straight into Cloudflare R2. 501 means R2 is not configured, and
// the client then falls back to POST /api/charts.
export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const backend = chartBackend();
  if (backend === "none") return fail("Chart uploads need MongoDB. Set MONGODB_URI.", 503);
  if (backend !== "r2") return fail("Direct upload is not configured", 501);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return fail("Expected JSON", 400);
  }
  const tradeId = String(b.tradeId ?? "");
  const mime = String(b.mime ?? "");
  const thumbMime = String(b.thumbMime ?? "");
  if (!UUID.test(tradeId)) return fail("tradeId is invalid", 400);
  if (!ALLOWED_MIME.has(mime) || !ALLOWED_MIME.has(thumbMime)) return fail("Images must be WebP, JPEG or PNG", 415);

  try {
    return Response.json(await createUpload(tradeId, mime, thumbMime));
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

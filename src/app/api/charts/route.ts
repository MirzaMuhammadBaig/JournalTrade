import { NextRequest } from "next/server";
import { ALLOWED_MIME, MAX_FULL_BYTES, MAX_THUMB_BYTES, chartBackend, storeViaServer } from "@/lib/charts";
import { CHART_TFS, type ChartTf } from "@/lib/types";
import { requireAuth } from "@/lib/require-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (message: string, status: number) => Response.json({ error: message }, { status });

// POST /api/charts  (multipart: tradeId, tf, file, thumb, width, height)
// Upload that passes through the app. Stores the bytes in R2 when configured (for
// browsers that cannot reach R2 directly), otherwise in MongoDB. See ./presign.
export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  if (chartBackend() === "none") return fail("Chart uploads need MongoDB. Set MONGODB_URI.", 503);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Expected multipart form data", 400);
  }

  const tradeId = String(form.get("tradeId") ?? "");
  const tf = String(form.get("tf") ?? "") as ChartTf;
  const file = form.get("file");
  const thumb = form.get("thumb");
  const width = Number(form.get("width"));
  const height = Number(form.get("height"));

  if (!UUID.test(tradeId)) return fail("tradeId is invalid", 400);
  if (!CHART_TFS.includes(tf)) return fail(`tf must be one of ${CHART_TFS.join(", ")}`, 400);
  if (!(file instanceof Blob) || !(thumb instanceof Blob)) return fail("file and thumb are required", 400);
  if (!ALLOWED_MIME.has(file.type) || !ALLOWED_MIME.has(thumb.type)) return fail("Images must be WebP, JPEG or PNG", 415);
  if (file.size > MAX_FULL_BYTES) return fail("Chart image is too large after compression (max 3.5 MB)", 413);
  if (thumb.size > MAX_THUMB_BYTES) return fail("Thumbnail is too large", 413);
  if (!(width > 0 && height > 0 && width <= 10000 && height <= 10000)) return fail("width and height are invalid", 400);

  try {
    const chart = await storeViaServer({
      tradeId,
      tf,
      mime: file.type,
      data: new Uint8Array(await file.arrayBuffer()),
      thumbMime: thumb.type,
      thumb: new Uint8Array(await thumb.arrayBuffer()),
      width: Math.round(width),
      height: Math.round(height),
    });
    return Response.json({ chart }, { status: 201 });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

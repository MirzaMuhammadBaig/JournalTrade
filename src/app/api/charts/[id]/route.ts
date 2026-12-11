import { NextRequest } from "next/server";
import { chartBackend, readChart, removeChart } from "@/lib/charts";
import { requireAuth } from "@/lib/require-auth";

type Ctx = { params: Promise<{ id: string }> };

const fail = (message: string, status: number) => Response.json({ error: message }, { status });

// GET /api/charts/:id[?size=thumb]
// A chart id never changes content (replacing a chart creates a new id), so the
// response is cached for a year in your own browser (private: never in a shared
// cache, since charts are behind the login). Works for charts in R2 and in MongoDB.
export async function GET(req: NextRequest, ctx: Ctx) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (chartBackend() === "none") return fail("MongoDB is not configured", 503);
  const size = req.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full";
  try {
    const img = await readChart(id, size);
    if (!img) return fail("Not found", 404);
    const headers: Record<string, string> = {
      "Content-Type": img.mime,
      "Cache-Control": "private, max-age=31536000, immutable",
    };
    if (img.length) headers["Content-Length"] = String(img.length);
    return new Response(img.body, { headers });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (chartBackend() === "none") return fail("MongoDB is not configured", 503);
  try {
    const ok = await removeChart(id);
    if (!ok) return fail("Not found", 404);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

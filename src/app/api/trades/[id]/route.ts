import { NextRequest } from "next/server";
import { deleteTrade, getTrade, updateTrade } from "@/lib/store";
import { parseTradeInput } from "@/lib/validate";
import { requireAuth } from "@/lib/require-auth";

type Ctx = { params: Promise<{ id: string }> };

function sourceOf(req: NextRequest): "neon" | "mongo" | null {
  const s = req.nextUrl.searchParams.get("source");
  return s === "neon" || s === "mongo" ? s : null;
}

const fail = (e: unknown, status = 500) =>
  Response.json({ error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET(req: NextRequest, ctx: Ctx) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const source = sourceOf(req);
  if (!source) return fail("source query param required", 400);
  try {
    const trade = await getTrade(id, source);
    if (!trade) return fail("Not found", 404);
    return Response.json({ trade });
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const source = sourceOf(req);
  if (!source) return fail("source query param required", 400);
  let input;
  try {
    input = parseTradeInput(await req.json());
  } catch (e) {
    return fail(e, 400);
  }
  try {
    const trade = await updateTrade(id, source, input);
    if (!trade) return fail("Not found", 404);
    return Response.json({ trade });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const source = sourceOf(req);
  if (!source) return fail("source query param required", 400);
  try {
    const ok = await deleteTrade(id, source);
    if (!ok) return fail("Not found", 404);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

import { NextRequest } from "next/server";
import { deleteTrade, updateTrade } from "@/lib/store";
import { parseTradeInput } from "@/lib/validate";

type Ctx = { params: Promise<{ id: string }> };

function sourceOf(req: NextRequest): "neon" | "mongo" | null {
  const s = req.nextUrl.searchParams.get("source");
  return s === "neon" || s === "mongo" ? s : null;
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const source = sourceOf(req);
  if (!source) return Response.json({ error: "source query param required" }, { status: 400 });
  let input;
  try {
    input = parseTradeInput(await req.json());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  try {
    const trade = await updateTrade(id, source, input);
    if (!trade) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ trade });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const source = sourceOf(req);
  if (!source) return Response.json({ error: "source query param required" }, { status: 400 });
  try {
    const ok = await deleteTrade(id, source);
    if (!ok) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

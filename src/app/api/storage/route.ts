import { connection, type NextRequest } from "next/server";
import { storageInfo } from "@/lib/store";
import { requireAuth } from "@/lib/require-auth";

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  await connection(); // always compute per request, never prerender
  try {
    return Response.json(await storageInfo());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

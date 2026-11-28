import { connection } from "next/server";
import { storageInfo } from "@/lib/store";

export async function GET() {
  await connection(); // always compute per request, never prerender
  try {
    return Response.json(await storageInfo());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

import { NextRequest } from "next/server";
import { createTrade, listTrades } from "@/lib/store";
import { applyFilters, exportRow, filtersFromSearchParams, toCSV } from "@/lib/filters";
import { parseTradeInput } from "@/lib/validate";
import { requireAuth } from "@/lib/require-auth";

function errorResponse(e: unknown, status = 500) {
  const message = e instanceof Error ? e.message : String(e);
  return Response.json({ error: message }, { status });
}

const DOWNLOADS = {
  csv: { ext: "csv", type: "text/csv; charset=utf-8" },
  json: { ext: "json", type: "application/json; charset=utf-8" },
  xlsx: { ext: "xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  docx: { ext: "docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  pdf: { ext: "pdf", type: "application/pdf" },
} as const;

export type DownloadFormat = keyof typeof DOWNLOADS;
const isDownload = (v: string | null): v is DownloadFormat => v !== null && v in DOWNLOADS;

// GET /api/trades?year=2026&month=9&format=csv|json|xlsx|docx|pdf
// Without `format` returns JSON { trades } for the app. With `format` returns a
// downloadable file of the filtered trades, with links to their charts.
export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  try {
    const sp = req.nextUrl.searchParams;
    const filters = filtersFromSearchParams(sp);
    const trades = applyFilters(await listTrades(), filters);
    const format = sp.get("format");
    if (!isDownload(format)) return Response.json({ trades });

    const origin = req.nextUrl.origin;
    // The heavy document libraries load only for the format actually asked for.
    let body: string | Uint8Array;
    switch (format) {
      case "csv":
        body = toCSV(trades, origin);
        break;
      case "json":
        body = JSON.stringify(trades.map((t) => exportRow(t, origin)), null, 2);
        break;
      case "xlsx":
        body = (await import("@/lib/export/xlsx")).buildXlsx(trades, origin);
        break;
      case "docx":
        body = await (await import("@/lib/export/docx")).buildDocx(trades, filters, origin);
        break;
      case "pdf":
        body = await (await import("@/lib/export/pdf")).buildPdf(trades, filters, origin);
        break;
    }

    const { ext, type } = DOWNLOADS[format];
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(body as BodyInit, {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="trade-journal-${stamp}.${ext}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  let input;
  try {
    input = parseTradeInput(await req.json());
  } catch (e) {
    return errorResponse(e, 400);
  }
  try {
    const trade = await createTrade(input);
    return Response.json({ trade }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

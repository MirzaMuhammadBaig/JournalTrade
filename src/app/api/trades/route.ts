import { NextRequest } from "next/server";
import { createTrade, listTrades } from "@/lib/store";
import { applyFilters, exportRow, filtersFromSearchParams, toCSV } from "@/lib/filters";
import { parseTradeInput } from "@/lib/validate";
import { requireAuth } from "@/lib/require-auth";

function errorResponse(e: unknown, status = 500) {
  const message = e instanceof Error ? e.message : String(e);
  return Response.json({ error: message }, { status });
}

// GET /api/trades?year=2026&month=9&format=csv|json
// Without `format` returns JSON { trades }. With `format=csv` or `format=json`
// returns a downloadable file of the filtered trades, with links to their charts.
export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;
  try {
    const sp = req.nextUrl.searchParams;
    const filters = filtersFromSearchParams(sp);
    const trades = applyFilters(await listTrades(), filters);
    const format = sp.get("format");
    const stamp = new Date().toISOString().slice(0, 10);
    const origin = req.nextUrl.origin;

    if (format === "csv") {
      return new Response(toCSV(trades, origin), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="trades-${stamp}.csv"`,
        },
      });
    }
    if (format === "json") {
      return new Response(JSON.stringify(trades.map((t) => exportRow(t, origin)), null, 2), {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="trades-${stamp}.json"`,
        },
      });
    }
    return Response.json({ trades });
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

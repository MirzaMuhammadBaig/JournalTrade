// Excel workbook: one row per trade, one column per field.
import * as XLSX from "@e965/xlsx";
import { exportLabels, exportRow } from "../filters";
import type { Trade } from "../types";

/** Roughly how wide each column should open, in characters. */
function columnWidth(label: string, values: (string | number | null)[]): number {
  const longest = values.reduce<number>((max, v) => Math.max(max, v == null ? 0 : String(v).split("\n")[0].length), label.length);
  return Math.min(Math.max(longest + 2, 10), 60);
}

export function buildXlsx(trades: Trade[], origin = ""): Buffer {
  const labels = exportLabels();
  const rows = trades.map((t) => exportRow(t, origin));

  const sheet = XLSX.utils.json_to_sheet(rows, { header: labels });
  sheet["!cols"] = labels.map((l) => ({ wch: columnWidth(l, rows.map((r) => r[l])) }));
  // Filter arrows on the header row, so you can sort and filter inside Excel.
  if (rows.length) {
    sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: labels.length - 1 } }) };
  }
  // Note: this writer does not support frozen panes, so the header row is not
  // pinned. The filter row above gives sorting and filtering, which matters more.
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Trades");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}

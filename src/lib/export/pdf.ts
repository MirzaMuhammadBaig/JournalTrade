// PDF report: one trade per page, laid out with pdf-lib.
// pdf-lib's built-in fonts only cover WinAnsi, so every string is sanitised
// before it is drawn; an unsupported character would otherwise throw.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { buildTradeReport, filterSummary, longDate } from "./report";
import type { Trade, TradeFilters } from "../types";

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const WIDTH = A4[0] - MARGIN * 2;
const INK = rgb(0.09, 0.09, 0.11);
const MUTED = rgb(0.45, 0.47, 0.52);
const RULE = rgb(0.85, 0.86, 0.88);

// Characters WinAnsi can draw beyond plain ASCII and Latin-1.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const SUBSTITUTES: Record<string, string> = {
  "→": "->", "←": "<-", "↑": "^", "↓": "v", "⇒": "=>",
  "✓": "Yes", "✔": "Yes", "✗": "No", "✘": "No",
  "≥": ">=", "≤": "<=", "≠": "!=", "≈": "~", "∞": "inf",
};

/** Makes any text safe for the built-in fonts, keeping line breaks. */
export function sanitize(text: string): string {
  let out = "";
  for (const ch of text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ")) {
    const code = ch.codePointAt(0)!;
    if (ch === "\n" || (code >= 32 && code <= 126) || (code >= 160 && code <= 255) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else out += SUBSTITUTES[ch] ?? ""; // drop anything else (emoji, other scripts)
  }
  return out;
}

/** Splits text into lines that fit `maxWidth`, breaking very long words if needed. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of sanitize(text).split("\n")) {
    if (paragraph === "") {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // A single word wider than the page (e.g. a long URL): break it by character.
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        line = word;
      } else {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = "";
          }
          chunk += ch;
        }
        line = chunk;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function buildPdf(trades: Trade[], filters: TradeFilters, origin = ""): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Trade Journal");
  pdf.setCreator("Trade Journal");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = pdf.addPage(A4);
  let y = A4[1] - MARGIN;

  const newPage = () => {
    page = pdf.addPage(A4);
    y = A4[1] - MARGIN;
  };
  /** Starts a new page when the next block would not fit. */
  const need = (height: number) => {
    if (y - height < MARGIN + 24) newPage();
  };
  const write = (text: string, opts: { font?: PDFFont; size?: number; color?: typeof INK; gap?: number; indent?: number } = {}) => {
    const font = opts.font ?? regular;
    const size = opts.size ?? 10;
    const indent = opts.indent ?? 0;
    const lineHeight = size * 1.42;
    for (const line of wrap(text, font, size, WIDTH - indent)) {
      need(lineHeight);
      y -= lineHeight;
      if (line) page.drawText(line, { x: MARGIN + indent, y, size, font, color: opts.color ?? INK });
    }
    y -= opts.gap ?? 0;
  };
  const rule = () => {
    need(10);
    y -= 6;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + WIDTH, y }, thickness: 0.75, color: RULE });
    y -= 10;
  };

  // Cover heading
  write("Trade Journal", { font: bold, size: 22, gap: 4 });
  write(
    `${trades.length} ${trades.length === 1 ? "trade" : "trades"} · ${filterSummary(filters)}`,
    { size: 9.5, color: MUTED, gap: 2 },
  );
  write(`Exported ${longDate(new Date().toISOString().slice(0, 10))}`, { size: 9.5, color: MUTED, gap: 6 });
  rule();

  if (trades.length === 0) write("No trades matched these filters.", { size: 10, color: MUTED });

  trades.forEach((t, i) => {
    const report = buildTradeReport(t, origin);
    if (i > 0) newPage();
    else need(60);

    write(report.heading, { font: bold, size: 14, gap: 8 });

    for (const section of report.sections) {
      need(40);
      write(section.title.toUpperCase(), { font: bold, size: 8.5, color: MUTED, gap: 3 });
      for (const field of section.fields) {
        need(28);
        write(field.question, { font: bold, size: 9.5, gap: 1 });
        if (field.hint) write(field.hint, { size: 8.5, color: MUTED, gap: 1 });
        write(field.value, { size: 10.5, gap: 7, indent: 10 });
      }
      y -= 4;
    }

    if (report.charts.length) {
      need(40);
      write("CHARTS", { font: bold, size: 8.5, color: MUTED, gap: 3 });
      for (const chart of report.charts) {
        write(`${chart.tf}:  ${chart.url}`, { size: 9, gap: 2, indent: 10 });
      }
      write("Screenshots open in the journal, so you need to be signed in.", { size: 8.5, color: MUTED, gap: 4 });
    }
  });

  // Page numbers, added once the total is known.
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, {
      x: A4[0] - MARGIN - regular.widthOfTextAtSize(label, 8),
      y: MARGIN - 18,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });

  return pdf.save();
}

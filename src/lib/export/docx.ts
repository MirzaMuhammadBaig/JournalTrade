// Word document: a readable report, one trade per page.
import { Document, ExternalHyperlink, HeadingLevel, PageBreak, Packer, Paragraph, TextRun } from "docx";
import { buildTradeReport, filterSummary, longDate } from "./report";
import type { Trade, TradeFilters } from "../types";

const MUTED = "6B7280";

/** Keeps the writer's own line breaks inside one paragraph. */
function answer(value: string): Paragraph {
  const lines = value.split("\n");
  return new Paragraph({
    spacing: { after: 160 },
    children: lines.map((line, i) => new TextRun(i === 0 ? line : { text: line, break: 1 })),
  });
}

export async function buildDocx(trades: Trade[], filters: TradeFilters, origin = ""): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({ text: "Trade Journal", heading: HeadingLevel.TITLE }),
    new Paragraph({
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: `${trades.length} ${trades.length === 1 ? "trade" : "trades"} · ${filterSummary(filters)} · exported ${longDate(new Date().toISOString().slice(0, 10))}`,
          color: MUTED,
          size: 20,
        }),
      ],
    }),
  ];

  if (trades.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: "No trades matched these filters.", italics: true })] }));
  }

  trades.forEach((t, i) => {
    const report = buildTradeReport(t, origin);
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 120, after: 160 },
        children: i === 0 ? [new TextRun(report.heading)] : [new PageBreak(), new TextRun(report.heading)],
      }),
    );

    for (const section of report.sections) {
      children.push(new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }));
      for (const field of section.fields) {
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: field.question, bold: true, size: 20 }),
              ...(field.hint ? [new TextRun({ text: `  ${field.hint}`, color: MUTED, size: 18 })] : []),
            ],
          }),
        );
        children.push(answer(field.value));
      }
    }

    if (report.charts.length) {
      children.push(new Paragraph({ text: "Charts", heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }));
      for (const chart of report.charts) {
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: `${chart.tf}:  `, bold: true, size: 20 }),
              new ExternalHyperlink({ link: chart.url, children: [new TextRun({ text: "open screenshot", style: "Hyperlink", size: 20 })] }),
            ],
          }),
        );
      }
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: "Screenshots open in the journal, so you need to be signed in.", color: MUTED, size: 18, italics: true })],
        }),
      );
    }
  });

  const doc = new Document({
    creator: "Trade Journal",
    title: "Trade Journal",
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22 } },
        title: { run: { size: 44, bold: true } },
        heading1: { run: { size: 28, bold: true } },
        heading2: { run: { size: 22, bold: true, color: MUTED } },
      },
    },
    sections: [
      {
        properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children,
      },
    ],
  });

  // Packer returns a Node Buffer when running on the server.
  return Packer.toBuffer(doc) as Promise<Buffer>;
}

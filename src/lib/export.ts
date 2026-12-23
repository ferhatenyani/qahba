"use client";

import { pdfSafe, todayISO } from "./format";

export type Sheet = {
  name: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  numFmt?: Record<number, string>; // column index -> Excel number format
};

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function slug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function exportExcel(filename: string, sheets: Sheet[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Qehba";
  wb.created = new Date();
  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.name.slice(0, 31).replace(/[\\/?*[\]:]/g, " "), {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    ws.addRow(sh.headers);
    for (const r of sh.rows) ws.addRow(r.map((v) => (v === undefined ? null : v)));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FF14213D" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F6F8" } };
    head.border = { bottom: { style: "thin", color: { argb: "FFCDD2DA" } } };
    sh.headers.forEach((h, i) => {
      const col = ws.getColumn(i + 1);
      const maxLen = Math.max(h.length, ...sh.rows.slice(0, 300).map((r) => String(r[i] ?? "").length));
      col.width = Math.min(48, Math.max(10, maxLen + 2));
      if (sh.numFmt?.[i]) col.numFmt = sh.numFmt[i];
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sh.headers.length } };
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}-${todayISO()}.xlsx`);
}

export async function readExcel(file: File): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return { headers: [], rows: [] };
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col - 1] = String(cellValue(cell.value) ?? `Colonne ${col}`).trim();
  });
  const rows: Record<string, unknown>[] = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const obj: Record<string, unknown> = {};
    let any = false;
    headers.forEach((h, i) => {
      const v = cellValue(row.getCell(i + 1).value);
      if (v !== null && v !== "") any = true;
      obj[h] = v;
    });
    if (any) rows.push(obj);
  });
  return { headers: headers.filter(Boolean), rows };
}

function cellValue(v: unknown): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.result !== undefined) return o.result;
    if (o.text !== undefined) return o.text;
    return String(v);
  }
  return v;
}

/* ---------------- PDF ---------------- */

export type PdfCompany = { name: string; owner?: string; phone?: string; email?: string; address?: string; rc?: string; nif?: string };

const INK: [number, number, number] = [20, 33, 61];
const MUTED: [number, number, number] = [95, 107, 122];
const RULE: [number, number, number] = [205, 210, 218];

export async function loadPdf(orientation: "p" | "l" = "p") {
  const [{ jsPDF }, autoTable] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  doc.setFont("helvetica", "normal");
  return { doc, autoTable: autoTable.default };
}

export function pdfHeader(
  doc: import("jspdf").jsPDF,
  company: PdfCompany,
  title: string,
  meta: string[] = [],
) {
  const W = doc.internal.pageSize.getWidth();
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(pdfSafe(company.name || "Qehba"), 14, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const lines = [company.owner, company.address, [company.phone, company.email].filter(Boolean).join("  ·  "), [company.rc && `RC ${company.rc}`, company.nif && `NIF ${company.nif}`].filter(Boolean).join("  ·  ")].filter(Boolean) as string[];
  lines.forEach((l, i) => doc.text(pdfSafe(l), 14, 23.5 + i * 4));

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(pdfSafe(title), W - 14, 18, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  meta.forEach((m, i) => doc.text(pdfSafe(m), W - 14, 24 + i * 4.5, { align: "right" }));
  const y = Math.max(23.5 + lines.length * 4, 24 + meta.length * 4.5) + 3;
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(14, y, W - 14, y);
  return y + 6;
}

export function pdfFooter(doc: import("jspdf").jsPDF) {
  const n = doc.getNumberOfPages();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Page ${i} / ${n}`, W - 14, H - 8, { align: "right" });
    doc.text(pdfSafe(`Édité le ${new Date().toLocaleDateString("fr-FR")}`), 14, H - 8);
  }
}

export const tableStyles = {
  styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, lineColor: RULE, lineWidth: 0 },
  headStyles: { fillColor: [245, 246, 248] as [number, number, number], textColor: INK, fontStyle: "bold" as const, lineWidth: { bottom: 0.3 }, lineColor: RULE },
  bodyStyles: { lineWidth: { bottom: 0.1 }, lineColor: [227, 230, 235] as [number, number, number] },
  margin: { left: 14, right: 14 },
};

export async function exportTablePdf(opts: {
  title: string;
  subtitle?: string;
  company: PdfCompany;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  align?: ("left" | "right")[];
  nowrap?: boolean[];
  totals?: (string | null)[];
}) {
  const landscape = opts.headers.length > 6;
  const { doc, autoTable } = await loadPdf(landscape ? "l" : "p");
  const y = pdfHeader(doc, opts.company, opts.title, [opts.subtitle ?? "", `${opts.rows.length} ligne(s)`].filter(Boolean));
  const columnStyles: Record<number, { halign?: "left" | "right"; cellWidth?: "wrap" | "auto" }> = {};
  opts.align?.forEach((a, i) => (columnStyles[i] = { ...columnStyles[i], halign: a }));
  opts.nowrap?.forEach((n, i) => n && (columnStyles[i] = { ...columnStyles[i], cellWidth: "wrap" }));
  autoTable(doc, {
    ...tableStyles,
    startY: y,
    head: [opts.headers.map(pdfSafe)],
    body: opts.rows.map((r) => r.map((v) => pdfSafe(v == null ? "" : String(v)))),
    foot: opts.totals ? [opts.totals.map((t) => pdfSafe(t ?? ""))] : undefined,
    footStyles: { fillColor: [255, 255, 255], textColor: INK, fontStyle: "bold", lineWidth: { top: 0.3 }, lineColor: RULE },
    columnStyles,
    didParseCell: (d) => {
      if ((d.section === "head" || d.section === "foot") && opts.align?.[d.column.index] === "right") d.cell.styles.halign = "right";
    },
  });
  pdfFooter(doc);
  doc.save(`${slug(opts.title)}-${todayISO()}.pdf`);
}

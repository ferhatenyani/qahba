"use client";

import { date as fmtDate, money, pdfSafe, round2, todayISO } from "./format";
import { methodLabel, PAY_STATUS } from "./labels";
import type { Client, Ledger, Order, Payment } from "./ledger";
import type { Company } from "@/server/data";

/* ---------------- Excel ---------------- */

export type Sheet = {
  name: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  /** Column index → Excel number format. */
  numFmt?: Record<number, string>;
  /** Bold totals line at the bottom. */
  totals?: (string | number | null)[];
};

const DA = '#,##0.## "DA"';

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
    const ws = wb.addWorksheet(sh.name.slice(0, 31).replace(/[\\/?*[\]:]/g, " "), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(sh.headers);
    for (const r of sh.rows) ws.addRow(r.map((v) => (v === undefined ? null : v)));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FF111827" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F7F9" } };
    head.border = { bottom: { style: "thin", color: { argb: "FFD3D7DF" } } };
    if (sh.totals) {
      const tr = ws.addRow(sh.totals);
      tr.font = { bold: true };
      tr.border = { top: { style: "thin", color: { argb: "FFD3D7DF" } } };
    }
    sh.headers.forEach((h, i) => {
      const col = ws.getColumn(i + 1);
      const maxLen = Math.max(h.length, ...sh.rows.slice(0, 300).map((r) => String(r[i] ?? "").length));
      col.width = Math.min(48, Math.max(10, maxLen + 3));
      if (sh.numFmt?.[i]) col.numFmt = sh.numFmt[i];
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sh.headers.length } };
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}-${todayISO()}.xlsx`);
}

const xlDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

function ordersSheet(orders: Order[], name = "Commandes"): Sheet {
  const sum = (f: (o: Order) => number) => round2(orders.reduce((n, o) => n + f(o), 0));
  return {
    name,
    headers: ["Date", "N°", "Client", "Détails", "Total", "Payé", "Reste à payer", "État"],
    rows: orders.map((o) => [xlDate(o.date) as unknown as string, o.number, o.clientName, o.notes ?? "", o.total, o.paid, o.balance, PAY_STATUS[o.status].label]),
    numFmt: { 0: "dd/mm/yyyy", 4: DA, 5: DA, 6: DA },
    totals: ["Total", `${orders.length} commandes`, null, null, sum((o) => o.total), sum((o) => o.paid), sum((o) => o.balance), null],
  };
}

function paymentsSheet(payments: Payment[]): Sheet {
  return {
    name: "Paiements",
    headers: ["Date", "Client", "Commande", "Montant", "Mode", "Note"],
    rows: payments.map((p) => [xlDate(p.date) as unknown as string, p.clientName, p.orderNumber ?? "", p.amount, methodLabel(p.method), p.notes ?? ""]),
    numFmt: { 0: "dd/mm/yyyy", 3: DA },
    totals: ["Total", null, null, round2(payments.reduce((n, p) => n + p.amount, 0)), null, null],
  };
}

function clientsSheet(clients: Client[]): Sheet {
  const sum = (f: (c: Client) => number) => round2(clients.reduce((n, c) => n + f(c), 0));
  return {
    name: "Clients",
    headers: ["Client", "Téléphone", "Ville", "Adresse", "Commandes", "Total commandé", "Total payé", "Reste à payer", "dont anciennes créances"],
    rows: clients.map((c) => [c.name, c.phone ?? "", c.city ?? "", c.address ?? "", c.orderCount, c.ordered, c.paid, round2(c.currentDebt + c.oldDebt), c.oldDebt]),
    numFmt: { 5: DA, 6: DA, 7: DA, 8: DA },
    totals: ["Total", null, null, null, sum((c) => c.orderCount), sum((c) => c.ordered), sum((c) => c.paid), sum((c) => c.currentDebt + c.oldDebt), sum((c) => c.oldDebt)],
  };
}

export function exportOrders(orders: Order[], label: string) {
  return exportExcel(`commandes-${slug(label)}`, [ordersSheet(orders)]);
}

export function exportClients(clients: Client[]) {
  return exportExcel("clients", [clientsSheet(clients)]);
}

export function exportAll(L: Ledger) {
  return exportExcel("qehba-sauvegarde", [clientsSheet(L.clients), ordersSheet(L.orders), paymentsSheet(L.payments), ordersSheet(L.orders.filter((o) => o.old), "Anciennes créances")]);
}

export function exportStatementExcel(c: Client, orders: Order[], payments: Payment[]) {
  return exportExcel(`releve-${slug(c.name)}`, [statementSheet(orders, payments), ordersSheet(orders), paymentsSheet(payments)]);
}

type Line = { date: string; ref: string; label: string; debit: number; credit: number; order: number };

function statementLines(orders: Order[], payments: Payment[]) {
  const lines: Line[] = [
    ...orders.map((o) => ({ date: o.date, ref: o.number, label: o.notes ? `Commande : ${o.notes}` : "Commande", debit: o.total, credit: 0, order: 0 })),
    ...payments.map((p) => ({
      date: p.date,
      ref: p.orderNumber ?? "",
      label: `Paiement ${methodLabel(p.method).toLowerCase()}${p.notes ? ` (${p.notes})` : ""}`,
      debit: 0,
      credit: p.amount,
      order: 1,
    })),
  ].sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));
  let bal = 0;
  return lines.map((l) => {
    bal = round2(bal + l.debit - l.credit);
    return { ...l, balance: bal };
  });
}

function statementSheet(orders: Order[], payments: Payment[]): Sheet {
  const lines = statementLines(orders, payments);
  return {
    name: "Relevé",
    headers: ["Date", "Pièce", "Libellé", "Débit (commandé)", "Crédit (payé)", "Solde"],
    rows: lines.map((l) => [xlDate(l.date) as unknown as string, l.ref, l.label, l.debit || null, l.credit || null, l.balance]),
    numFmt: { 0: "dd/mm/yyyy", 3: DA, 4: DA, 5: DA },
    totals: ["Total", null, null, round2(orders.reduce((n, o) => n + o.total, 0)), round2(payments.reduce((n, p) => n + p.amount, 0)), lines.at(-1)?.balance ?? 0],
  };
}

/* ---------------- PDF ---------------- */

const INK: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [91, 100, 116];
const RULE: [number, number, number] = [211, 215, 223];
const DEBT: [number, number, number] = [200, 38, 27];

async function loadPdf() {
  const [{ jsPDF }, autoTable] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
  doc.setFont("helvetica", "normal");
  return { doc, autoTable: autoTable.default };
}

export async function statementPdf(c: Client, orders: Order[], payments: Payment[], company: Company, today: string) {
  const { doc, autoTable } = await loadPdf();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(pdfSafe(company.name || "Qehba"), 14, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  [company.address, company.phone].filter(Boolean).forEach((l, i) => doc.text(pdfSafe(l), 14, 23.5 + i * 4));

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Relevé de compte", W - 14, 18, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(pdfSafe(`Au ${fmtDate(today, "num")}`), W - 14, 24, { align: "right" });
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(14, 34, W - 14, 34);

  doc.setFontSize(8.5);
  doc.text("Client", 14, 41);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...INK);
  doc.text(pdfSafe(c.name), 14, 46.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const info = [c.address, c.city, c.phone].filter(Boolean) as string[];
  info.forEach((l, i) => doc.text(pdfSafe(l), 14, 51.5 + i * 4.2));
  const y = 56 + info.length * 4.2;

  const lines = statementLines(orders, payments);
  autoTable(doc, {
    startY: y,
    styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, lineColor: RULE, lineWidth: 0 },
    headStyles: { fillColor: [246, 247, 249], textColor: INK, fontStyle: "bold", lineWidth: { bottom: 0.3 }, lineColor: RULE },
    bodyStyles: { lineWidth: { bottom: 0.1 }, lineColor: [231, 233, 238] },
    margin: { left: 14, right: 14 },
    head: [["Date", "Pièce", "Libellé", "Commandé", "Payé", "Solde"]],
    body: lines.map((l) => [fmtDate(l.date, "num"), pdfSafe(l.ref), pdfSafe(l.label), l.debit ? pdfSafe(money(l.debit)) : "", l.credit ? pdfSafe(money(l.credit)) : "", pdfSafe(money(l.balance))]),
    foot: [["", "", "Totaux", pdfSafe(money(c.ordered)), pdfSafe(money(c.paid)), pdfSafe(money(c.balance))]],
    footStyles: { fillColor: [255, 255, 255], textColor: INK, fontStyle: "bold", lineWidth: { top: 0.3 }, lineColor: RULE },
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
    didParseCell: (cell) => {
      if ((cell.section === "head" || cell.section === "foot") && cell.column.index >= 3) cell.cell.styles.halign = "right";
    },
  });

  let ty = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  const debt = c.currentDebt + c.oldDebt;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...(debt > 0.005 ? DEBT : INK));
  doc.text(pdfSafe(debt > 0.005 ? `Reste à payer : ${money(debt)}` : c.credit > 0.005 ? `Avance : ${money(c.credit)}` : "Compte à jour"), W - 14, ty, { align: "right" });
  if (c.oldDebt > 0.005) {
    ty += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(pdfSafe(`dont ${money(c.oldDebt)} de plus d'un mois`), W - 14, ty, { align: "right" });
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.text(`Page ${i} / ${n}`, W - 14, H - 8, { align: "right" });
    doc.text(pdfSafe(`Édité le ${fmtDate(today, "num")}`), 14, H - 8);
  }
  doc.save(`releve-${slug(c.name)}-${today}.pdf`);
}

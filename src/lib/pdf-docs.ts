"use client";

import type { ClientDetail, OrderDetail } from "@/server/actions";
import type { Company } from "./types";
import { loadPdf, pdfFooter, pdfHeader, slug, tableStyles } from "./export";
import { date as fmtDate, money, pdfSafe, qty, round2 } from "./format";
import { labelOf, PAYMENT_METHODS } from "./labels";

const INK: [number, number, number] = [20, 33, 61];
const MUTED: [number, number, number] = [95, 107, 122];
const DEBT: [number, number, number] = [192, 38, 27];

function clientBlock(doc: import("jspdf").jsPDF, y: number, label: string, c: { name: string; address: string | null; city: string | null; wilaya: string | null; phone: string | null }) {
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(pdfSafe(label), 14, y);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...INK);
  doc.text(pdfSafe(c.name), 14, y + 5.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const lines = [c.address, [c.city, c.wilaya].filter(Boolean).join(", "), c.phone].filter(Boolean) as string[];
  lines.forEach((l, i) => doc.text(pdfSafe(l), 14, y + 10.5 + i * 4.2));
  return y + 12 + lines.length * 4.2;
}

export async function orderPdf(d: OrderDetail, company: Company, kind: "commande" | "livraison" = "commande") {
  const { doc, autoTable } = await loadPdf("p");
  const o = d.order;
  const title = kind === "livraison" ? "Bon de livraison" : "Bon de commande";
  const meta = [
    kind === "livraison" && o.deliveryNumber ? `N° ${o.deliveryNumber}` : `N° ${o.number}`,
    `Date : ${fmtDate(o.date, "num")}`,
    kind === "livraison" ? `Commande : ${o.number}` : o.dueDate ? `Échéance : ${fmtDate(o.dueDate, "num")}` : "",
  ].filter(Boolean);
  let y = pdfHeader(doc, company, title, meta);
  if (d.client) y = clientBlock(doc, y, "Client", d.client);
  y += 4;

  const W = doc.internal.pageSize.getWidth();
  if (kind === "livraison") {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [["Produit", "Conditionnement", "Quantité", "Unités"]],
      body: d.items.map((it) => [pdfSafe(it.productName), it.unitsPerCarton > 1 ? `${it.unitsPerCarton} u / carton` : "unité", pdfSafe(qty(it.units, it.unitsPerCarton)), String(it.units)]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" } },
      didParseCell: (c) => {
        if (c.section === "head" && c.column.index >= 2) c.cell.styles.halign = "right";
      },
    });
    const endY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text("Signature et cachet du client", 14, endY);
    doc.text("Signature du livreur", W / 2 + 4, endY);
    doc.setDrawColor(205, 210, 218);
    doc.rect(14, endY + 3, W / 2 - 20, 26);
    doc.rect(W / 2 + 4, endY + 3, W / 2 - 18, 26);
  } else {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [["Produit", "Quantité", "Prix unitaire", "Remise", "Montant"]],
      body: d.items.map((it) => [
        pdfSafe(it.productName),
        pdfSafe(qty(it.units, it.unitsPerCarton)),
        pdfSafe(money(it.unitPrice)),
        it.discountPct ? `${it.discountPct} %` : "",
        pdfSafe(money(it.lineTotal)),
      ]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
      didParseCell: (c) => {
        if (c.section === "head" && c.column.index >= 1) c.cell.styles.halign = "right";
      },
    });
    let ty = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
    const subtotal = round2(d.items.reduce((n, it) => n + it.lineTotal, 0));
    const rows: [string, string, boolean?, boolean?][] = [];
    if (o.discountPct) {
      rows.push(["Sous-total", money(subtotal)]);
      rows.push([`Remise ${o.discountPct} %`, `- ${money(subtotal - o.total)}`]);
    }
    rows.push(["Total", money(o.total), true]);
    if (o.paid > 0) rows.push(["Déjà payé", money(o.paid)]);
    if (o.credited > 0) rows.push(["Avoirs", money(o.credited)]);
    if (o.paid > 0 || o.credited > 0) rows.push(["Reste à payer", money(o.balance), true, o.balance > 0.005]);
    for (const [label, value, bold, red] of rows) {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(bold ? 11 : 9.5);
      doc.setTextColor(...(red ? DEBT : bold ? INK : MUTED));
      doc.text(pdfSafe(label), W - 74, ty);
      doc.text(pdfSafe(value), W - 14, ty, { align: "right" });
      ty += bold ? 6.5 : 5.5;
    }
    if (o.notes) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(doc.splitTextToSize(pdfSafe(`Note : ${o.notes}`), W - 100), 14, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7);
    }
  }
  pdfFooter(doc);
  doc.save(`${slug(title)}-${kind === "livraison" && o.deliveryNumber ? o.deliveryNumber : o.number}.pdf`);
}

export async function statementPdf(d: ClientDetail, company: Company) {
  const { doc, autoTable } = await loadPdf("p");
  const c = d.client;
  let y = pdfHeader(doc, company, "Relevé de compte", [`Au ${fmtDate(new Date().toISOString().slice(0, 10), "num")}`]);
  y = clientBlock(doc, y, "Client", c);
  y += 4;

  type Line = { date: string; ref: string; label: string; debit: number; credit: number; order: number };
  const lines: Line[] = [];
  for (const o of d.orders) {
    if (o.status === "annulee") continue;
    lines.push({ date: o.date, ref: o.number, label: o.deliveryNumber ? `Commande (BL ${o.deliveryNumber})` : "Commande", debit: o.total, credit: 0, order: 0 });
  }
  for (const p of d.payments) {
    if (p.status === "rejete") continue;
    lines.push({
      date: p.date,
      ref: p.reference ?? "",
      label: `${labelOf(PAYMENT_METHODS, p.method)}${p.status === "en_attente" ? " (à encaisser)" : ""}${p.orderNumber ? `, ${p.orderNumber}` : ""}`,
      debit: 0,
      credit: p.amount,
      order: 1,
    });
  }
  for (const cr of d.credits) {
    lines.push({ date: cr.date, ref: cr.number, label: `Avoir${cr.reason ? ` : ${cr.reason}` : ""}`, debit: 0, credit: cr.amount, order: 2 });
  }
  lines.sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));
  let bal = 0;
  const body = lines.map((l) => {
    bal = round2(bal + l.debit - l.credit);
    return [fmtDate(l.date, "num"), pdfSafe(l.ref), pdfSafe(l.label), l.debit ? pdfSafe(money(l.debit)) : "", l.credit ? pdfSafe(money(l.credit)) : "", pdfSafe(money(bal))];
  });
  autoTable(doc, {
    ...tableStyles,
    startY: y,
    head: [["Date", "Pièce", "Libellé", "Débit", "Crédit", "Solde"]],
    body,
    foot: [["", "", "Totaux", pdfSafe(money(c.ordered)), pdfSafe(money(c.paid + c.credited)), pdfSafe(money(c.balance))]],
    footStyles: { fillColor: [255, 255, 255], textColor: INK, fontStyle: "bold", lineWidth: { top: 0.3 }, lineColor: [205, 210, 218] },
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
    didParseCell: (cell) => {
      if ((cell.section === "head" || cell.section === "foot") && cell.column.index >= 3) cell.cell.styles.halign = "right";
    },
  });
  const W = doc.internal.pageSize.getWidth();
  let ty = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...(c.balance > 0.005 ? DEBT : INK));
  doc.text(pdfSafe(c.balance > 0.005 ? `Solde dû : ${money(c.balance)}` : c.balance < -0.005 ? `Solde créditeur : ${money(-c.balance)}` : "Compte à jour"), W - 14, ty, { align: "right" });
  if (c.pendingCheques > 0) {
    ty += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(pdfSafe(`Dont ${money(c.pendingCheques)} en chèques ou traites pas encore encaissés.`), W - 14, ty, { align: "right" });
  }
  pdfFooter(doc);
  doc.save(`releve-${slug(c.name)}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

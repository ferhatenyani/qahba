"use client";

import * as React from "react";
import { ClipboardList, Plus, Truck } from "lucide-react";
import { Amount, Badge, Button, Empty } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { setOrderStatus } from "@/server/actions";
import { date as fmtDate, money } from "@/lib/format";
import { labelOf, ORDER_STATUS, PAY_STATE, toneOf } from "@/lib/labels";
import type { OrderRow } from "@/lib/types";

export function OrdersView({ rows }: { rows: OrderRow[] }) {
  const { open, lookups, mutated } = useApp();
  const monthStart = lookups.today.slice(0, 8) + "01";

  const columns = React.useMemo<Column<OrderRow>[]>(
    () => [
      { id: "number", header: "N°", type: "text", value: (r) => r.number, width: 140 },
      {
        id: "client",
        header: "Client",
        type: "text",
        value: (r) => r.clientName,
        width: 210,
        mobile: "title",
      },
      { id: "date", header: "Date", type: "date", value: (r) => r.date, width: 120, mobile: "subtitle" },
      { id: "total", header: "Montant", type: "money", value: (r) => r.total, width: 130, total: true },
      {
        id: "balance",
        header: "Reste à payer",
        type: "money",
        value: (r) => r.balance,
        cell: (r) => (r.balance > 0.005 ? <Amount value={r.balance} tone="debt" strong /> : <span className="text-faint">0</span>),
        width: 140,
        mobile: "amount",
        total: true,
      },
      {
        id: "payState",
        header: "Paiement",
        type: "enum",
        value: (r) => r.payState,
        options: PAY_STATE,
        cell: (r) => (
          <Badge tone={toneOf(PAY_STATE, r.payState)}>
            {labelOf(PAY_STATE, r.payState)}
            {r.payState === "en_retard" ? ` ${r.overdueDays} j` : ""}
          </Badge>
        ),
        width: 130,
        mobile: "badge",
      },
      {
        id: "status",
        header: "Livraison",
        type: "enum",
        value: (r) => r.status,
        options: ORDER_STATUS,
        cell: (r) => <Badge tone={toneOf(ORDER_STATUS, r.status)}>{labelOf(ORDER_STATUS, r.status)}</Badge>,
        width: 140,
        mobile: "badge",
      },
      { id: "dueDate", header: "Échéance", type: "date", value: (r) => r.dueDate, width: 120 },
      { id: "city", header: "Ville", type: "enum", value: (r) => r.clientCity, width: 130, hidden: true },
      { id: "deliveryNumber", header: "N° BL", type: "text", value: (r) => r.deliveryNumber, width: 130, hidden: true },
      { id: "deliveredAt", header: "Livrée le", type: "date", value: (r) => r.deliveredAt, width: 120, hidden: true },
      { id: "paid", header: "Payé", type: "money", value: (r) => r.paid, width: 120, hidden: true, total: true },
      { id: "units", header: "Unités", type: "number", value: (r) => r.units, width: 100, hidden: true, total: true },
      { id: "commission", header: "Commission", type: "money", value: (r) => r.commission, width: 130, hidden: true, total: true },
      { id: "overdueDays", header: "Retard (j)", type: "number", value: (r) => r.overdueDays || null, width: 110, hidden: true },
      { id: "notes", header: "Note", type: "text", value: (r) => r.notes, width: 200, hidden: true },
    ],
    [],
  );

  const presets = React.useMemo<Preset<OrderRow>[]>(
    () => [
      { id: "unpaid", label: "Non payées", test: (r) => r.balance > 0.005 },
      { id: "late", label: "En retard", test: (r) => r.payState === "en_retard" },
      { id: "todeliver", label: "À livrer", test: (r) => r.status === "a_livrer" || r.status === "partielle" },
      { id: "month", label: "Ce mois", test: (r) => r.date >= monthStart },
    ],
    [monthStart],
  );

  const monthTotal = rows.filter((r) => r.date >= monthStart && r.status !== "annulee").reduce((n, r) => n + r.total, 0);

  return (
    <>
      <PageHeader
        title="Commandes"
        description={`${money(monthTotal)} commandés ce mois-ci`}
        actions={
          <Button variant="primary" onClick={() => open(spec("order-form"))}>
            <Plus /> Nouvelle commande
          </Button>
        }
      />
      <DataTable
        tableId="orders"
        title="Commandes"
        rows={rows}
        columns={columns}
        presets={presets}
        defaultSort={{ col: "date", dir: "desc" }}
        onOpen={(r) => open(spec("order", r.id))}
        entity="order"
        customEntity="order"
        searchPlaceholder="N°, client, note…"
        rowClassName={(r) => (r.status === "annulee" ? "opacity-55" : undefined)}
        preview={(r) => (
          <div className="flex flex-col gap-2">
            <div>
              <p className="font-semibold">{r.number}</p>
              <p className="text-[13px] text-muted">
                {r.clientName}, {fmtDate(r.date)}
              </p>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] text-muted">Total</span>
              <span className="tnum font-semibold">{money(r.total)}</span>
            </div>
            {r.balance > 0.005 ? (
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] text-muted">Reste à payer</span>
                <Amount value={r.balance} tone="debt" strong />
              </div>
            ) : null}
            <div className="flex flex-wrap gap-1">
              <Badge tone={toneOf(PAY_STATE, r.payState)}>{labelOf(PAY_STATE, r.payState)}</Badge>
              <Badge tone={toneOf(ORDER_STATUS, r.status)}>{labelOf(ORDER_STATUS, r.status)}</Badge>
            </div>
            <p className="text-[13px] text-muted">
              {r.itemCount} produit{r.itemCount > 1 ? "s" : ""}, {r.units} unités
            </p>
          </div>
        )}
        bulk={(sel, clear) => (
          <BulkButton
            icon={<Truck />}
            label="Marquer livrées"
            onClick={async () => {
              if (report(await setOrderStatus(sel.map((s) => s.id), "livree"))) {
                mutated();
                clear();
              }
            }}
          />
        )}
        importer={{
          entity: "order",
          title: "Commandes",
          help: "Une ligne par produit. Les lignes qui ont le même numéro de commande sont regroupées. Les clients inconnus sont créés automatiquement.",
          fields: [
            { key: "number", label: "N° commande", aliases: ["numero", "commande", "n°"], example: "A-001" },
            { key: "client", label: "Client", required: true, aliases: ["magasin"], example: "Supérette El Amel" },
            { key: "date", label: "Date", example: "15/12/2026" },
            { key: "dueDate", label: "Échéance", aliases: ["echeance"] },
            { key: "product", label: "Produit", required: true, aliases: ["article", "designation", "référence", "reference"], example: "Lave-sol citron 1L" },
            { key: "cartons", label: "Cartons", aliases: ["ct", "colis"], example: 5 },
            { key: "units", label: "Unités", aliases: ["quantite", "qte", "quantité"], example: 0 },
            { key: "unitsPerCarton", label: "Unités par carton", aliases: ["colisage", "pcb"] },
            { key: "unitPrice", label: "Prix unitaire", aliases: ["prix", "pu"], example: 180 },
            { key: "discountPct", label: "Remise %", aliases: ["remise"] },
            { key: "notes", label: "Note" },
          ],
        }}
        empty={<Empty icon={<ClipboardList />} title="Aucune commande" text="Créez votre première commande : choisissez un client puis ajoutez les produits." action={<Button variant="primary" onClick={() => open(spec("order-form"))}><Plus /> Nouvelle commande</Button>} />}
      />
    </>
  );
}

"use client";

import * as React from "react";
import { Paperclip, Plus, Receipt } from "lucide-react";
import { Button, Empty } from "@/components/ui/core";
import { DataTable, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { money } from "@/lib/format";
import type { ExpenseRow } from "@/lib/types";

export function ExpensesView({ rows }: { rows: ExpenseRow[] }) {
  const { open, lookups } = useApp();
  const month = lookups.today.slice(0, 7);
  const monthRows = rows.filter((r) => r.date.startsWith(month));
  const monthTotal = monthRows.reduce((n, r) => n + r.amount, 0);
  const byCat = Object.entries(
    monthRows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.category]: (acc[r.category] ?? 0) + r.amount }), {}),
  ).sort((a, b) => b[1] - a[1]);

  const columns = React.useMemo<Column<ExpenseRow>[]>(
    () => [
      { id: "date", header: "Date", type: "date", value: (r) => r.date, width: 120, mobile: "subtitle" },
      { id: "category", header: "Catégorie", type: "enum", value: (r) => r.category, width: 170, mobile: "title" },
      { id: "amount", header: "Montant", type: "money", value: (r) => r.amount, width: 130, mobile: "amount", total: true },
      { id: "description", header: "Description", type: "text", value: (r) => r.description, width: 280, mobile: "subtitle" },
      {
        id: "attachments",
        header: "Justificatif",
        type: "number",
        value: (r) => r.attachments,
        cell: (r) => (r.attachments ? <span className="inline-flex items-center gap-1 text-muted"><Paperclip className="size-3.5" />{r.attachments}</span> : <span className="text-faint">—</span>),
        width: 110,
      },
    ],
    [],
  );

  const presets = React.useMemo<Preset<ExpenseRow>[]>(
    () => [
      { id: "month", label: "Ce mois", test: (r) => r.date.startsWith(month) },
      { id: "nofile", label: "Sans justificatif", test: (r) => !r.attachments },
    ],
    [month],
  );

  return (
    <>
      <PageHeader
        title="Dépenses"
        description={`${money(monthTotal)} dépensés ce mois${byCat.length ? `, surtout en ${byCat[0][0].toLowerCase()} (${money(byCat[0][1])})` : ""}`}
        actions={
          <Button variant="primary" onClick={() => open(spec("expense-form"))}>
            <Plus /> Nouvelle dépense
          </Button>
        }
      />
      <DataTable
        tableId="expenses"
        title="Dépenses"
        rows={rows}
        columns={columns}
        presets={presets}
        defaultSort={{ col: "date", dir: "desc" }}
        onOpen={(r) => open(spec("expense-form", r.id))}
        entity="expense"
        customEntity="expense"
        searchPlaceholder="Catégorie, description…"
        importer={{
          entity: "expense",
          title: "Dépenses",
          fields: [
            { key: "date", label: "Date", example: "15/12/2026" },
            { key: "category", label: "Catégorie", aliases: ["type"], example: "Carburant" },
            { key: "amount", label: "Montant", required: true, aliases: ["somme", "prix"], example: 3000 },
            { key: "description", label: "Description", aliases: ["libelle", "note"] },
          ],
        }}
        empty={<Empty icon={<Receipt />} title="Aucune dépense" text="Notez vos frais (carburant, péage, repas…) pour connaître votre gain réel dans Statistiques." action={<Button variant="primary" onClick={() => open(spec("expense-form"))}><Plus /> Nouvelle dépense</Button>} />}
      />
    </>
  );
}

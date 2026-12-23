"use client";

import * as React from "react";
import { CircleCheck, FileText } from "lucide-react";
import { Amount, Empty, cn } from "@/components/ui/core";
import { toast } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { getClientDetail } from "@/server/actions";
import { statementPdf } from "@/lib/pdf-docs";
import { date as fmtDate, money } from "@/lib/format";

export type DebtRow = {
  id: number;
  name: string;
  city: string | null;
  wilaya: string | null;
  phone: string | null;
  tags: string[];
  custom: Record<string, unknown>;
  balance: number;
  notDue: number;
  b30: number;
  b60: number;
  b90: number;
  b90p: number;
  maxDays: number;
  pendingCheques: number;
  lastPayment: string | null;
  creditLimit: number | null;
};

const BUCKETS = [
  { key: "notDue", label: "Pas encore échu", color: "bg-rule-strong", text: "text-ink" },
  { key: "b30", label: "1 à 30 jours", color: "bg-due", text: "text-due" },
  { key: "b60", label: "31 à 60 jours", color: "bg-debt/60", text: "text-debt" },
  { key: "b90", label: "61 à 90 jours", color: "bg-debt/80", text: "text-debt" },
  { key: "b90p", label: "Plus de 90 jours", color: "bg-debt", text: "text-debt" },
] as const;

export function DebtsView({ rows }: { rows: DebtRow[] }) {
  const { open, lookups } = useApp();
  const totals = Object.fromEntries(BUCKETS.map((b) => [b.key, rows.reduce((n, r) => n + r[b.key], 0)])) as Record<(typeof BUCKETS)[number]["key"], number>;
  const total = rows.reduce((n, r) => n + r.balance, 0);
  const late = total - totals.notDue;
  const sumBuckets = BUCKETS.reduce((n, b) => n + totals[b.key], 0) || 1;

  const moneyCell = (v: number, cls?: string) => (v > 0.005 ? <span className={cn("tnum", cls)}>{money(v)}</span> : <span className="text-faint">—</span>);

  const columns = React.useMemo<Column<DebtRow>[]>(
    () => [
      { id: "name", header: "Client", type: "text", value: (r) => r.name, width: 220, mobile: "title" },
      { id: "balance", header: "Solde dû", type: "money", value: (r) => r.balance, cell: (r) => <Amount value={r.balance} tone="debt" strong />, width: 140, mobile: "amount", total: true },
      { id: "notDue", header: "Non échu", type: "money", value: (r) => r.notDue, cell: (r) => moneyCell(r.notDue), width: 120, total: true },
      { id: "b30", header: "1–30 j", type: "money", value: (r) => r.b30, cell: (r) => moneyCell(r.b30, "text-due"), width: 120, total: true },
      { id: "b60", header: "31–60 j", type: "money", value: (r) => r.b60, cell: (r) => moneyCell(r.b60, "text-debt"), width: 120, total: true },
      { id: "b90", header: "61–90 j", type: "money", value: (r) => r.b90, cell: (r) => moneyCell(r.b90, "text-debt"), width: 120, total: true },
      { id: "b90p", header: "+90 j", type: "money", value: (r) => r.b90p, cell: (r) => moneyCell(r.b90p, "font-semibold text-debt"), width: 120, total: true },
      { id: "maxDays", header: "Plus vieux retard", type: "number", value: (r) => r.maxDays || null, cell: (r) => (r.maxDays ? <span className="tnum">{r.maxDays} j</span> : <span className="text-faint">—</span>), width: 140, mobile: "subtitle" },
      { id: "lastPayment", header: "Dernier versement", type: "date", value: (r) => r.lastPayment, width: 150 },
      { id: "pendingCheques", header: "Chèques à encaisser", type: "money", value: (r) => r.pendingCheques, cell: (r) => moneyCell(r.pendingCheques, "text-due"), width: 160, total: true },
      { id: "city", header: "Ville", type: "text", value: (r) => r.city, width: 130, mobile: "subtitle" },
      { id: "wilaya", header: "Wilaya", type: "enum", value: (r) => r.wilaya, width: 120, hidden: true },
      { id: "phone", header: "Téléphone", type: "text", value: (r) => r.phone, width: 140 },
      { id: "tags", header: "Étiquettes", type: "tags", value: (r) => r.tags, width: 160, hidden: true },
    ],
    [],
  );

  const presets = React.useMemo<Preset<DebtRow>[]>(
    () => [
      { id: "late", label: "En retard", test: (r) => r.maxDays > 0 },
      { id: "30", label: "+30 jours", test: (r) => r.maxDays > 30 },
      { id: "90", label: "+90 jours", test: (r) => r.maxDays > 90 },
      { id: "nocheque", label: "Sans chèque en attente", test: (r) => r.pendingCheques <= 0 },
    ],
    [],
  );

  return (
    <>
      <PageHeader title="Créances" description="Ce que vos clients vous doivent, classé par ancienneté du retard." />

      <section className="mb-6 rounded-md border border-rule p-4 md:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-muted">Total à recevoir</p>
            <p className="tnum text-[32px] font-bold leading-none tracking-[-0.02em] text-debt md:text-[36px]">{money(total)}</p>
          </div>
          <p className="text-sm text-muted">
            {rows.length} client{rows.length > 1 ? "s" : ""}
            {late > 0.005 ? (
              <>
                , <span className="font-medium text-debt">{money(late)} en retard</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="mt-4 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          {BUCKETS.map((b) => (totals[b.key] > 0 ? <div key={b.key} className={b.color} style={{ width: `${(totals[b.key] / sumBuckets) * 100}%` }} /> : null))}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {BUCKETS.map((b) => (
            <div key={b.key} className="flex gap-2">
              <span className={cn("mt-1 size-2.5 shrink-0 rounded-[3px]", b.color)} />
              <div>
                <dt className="text-[12px] text-muted">{b.label}</dt>
                <dd className={cn("tnum text-[15px] font-semibold", totals[b.key] > 0.005 ? b.text : "text-faint")}>{money(totals[b.key])}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <DataTable
        tableId="debts"
        title="Créances"
        rows={rows}
        columns={columns}
        presets={presets}
        defaultSort={{ col: "balance", dir: "desc" }}
        onOpen={(r) => open(spec("client", r.id))}
        searchPlaceholder="Client, ville…"
        bulk={(sel) => (
          <BulkButton
            icon={<FileText />}
            label="Relevés PDF"
            onClick={async () => {
              toast(`Préparation de ${sel.length} relevé(s)…`);
              for (const r of sel) {
                const d = await getClientDetail(r.id);
                if (d) await statementPdf(d, lookups.settings.company);
              }
            }}
          />
        )}
        empty={<Empty icon={<CircleCheck />} title="Aucune créance" text={`Tous vos clients sont à jour. Dernière vérification : ${fmtDate(lookups.today)}.`} />}
      />
    </>
  );
}

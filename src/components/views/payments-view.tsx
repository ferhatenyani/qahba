"use client";

import * as React from "react";
import { Ban, Banknote, CheckCheck, Plus, Undo2 } from "lucide-react";
import { Badge, Button, Empty, Segmented, cn } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { setPaymentStatus } from "@/server/actions";
import { money, relativeDays } from "@/lib/format";
import { labelOf, PAYMENT_METHODS, PAYMENT_STATUS, toneOf } from "@/lib/labels";
import type { CreditRow, PaymentRow } from "@/lib/types";

type Tab = "payments" | "cheques" | "credits";

export function PaymentsView({ payments, credits, initialTab }: { payments: PaymentRow[]; credits: CreditRow[]; initialTab: Tab }) {
  const { open, lookups, mutated } = useApp();
  const [tab, setTab] = React.useState<Tab>(initialTab);
  const today = lookups.today;
  const month = today.slice(0, 7);
  const cheques = React.useMemo(() => payments.filter((p) => p.method === "cheque" || p.method === "traite"), [payments]);
  const pending = cheques.filter((p) => p.status === "en_attente");
  const collectedMonth = payments.filter((p) => p.status !== "rejete" && p.date.startsWith(month)).reduce((n, p) => n + p.amount, 0);

  const setTabUrl = (t: Tab) => {
    setTab(t);
    const u = new URL(window.location.href);
    u.searchParams.set("vue", t);
    window.history.replaceState(null, "", u.toString());
  };

  const payCols = React.useMemo<Column<PaymentRow>[]>(
    () => [
      { id: "date", header: "Date", type: "date", value: (r) => r.date, width: 120, mobile: "subtitle" },
      { id: "client", header: "Client", type: "text", value: (r) => r.clientName, width: 220, mobile: "title" },
      {
        id: "amount",
        header: "Montant",
        type: "money",
        value: (r) => r.amount,
        cell: (r) => <span className={cn("tnum font-semibold", r.status === "rejete" ? "text-muted line-through" : "text-paid")}>{money(r.amount)}</span>,
        width: 140,
        mobile: "amount",
        total: true,
      },
      { id: "method", header: "Mode", type: "enum", value: (r) => r.method, options: PAYMENT_METHODS, width: 110, mobile: "subtitle" },
      {
        id: "status",
        header: "État",
        type: "enum",
        value: (r) => r.status,
        options: PAYMENT_STATUS,
        cell: (r) => <Badge tone={toneOf(PAYMENT_STATUS, r.status)}>{labelOf(PAYMENT_STATUS, r.status)}</Badge>,
        width: 130,
        mobile: "badge",
      },
      { id: "order", header: "Commande", type: "text", value: (r) => r.orderNumber ?? (r.orderId ? "" : "Répartition auto"), width: 150 },
      { id: "reference", header: "N° chèque / traite", type: "text", value: (r) => r.reference, width: 150, hidden: true },
      { id: "bank", header: "Banque", type: "enum", value: (r) => r.bank, width: 110, hidden: true },
      { id: "dueDate", header: "Encaissement prévu", type: "date", value: (r) => r.dueDate, width: 150, hidden: true },
      { id: "notes", header: "Note", type: "text", value: (r) => r.notes, width: 200, hidden: true },
    ],
    [],
  );

  const chequeCols = React.useMemo<Column<PaymentRow>[]>(
    () => [
      {
        id: "dueDate",
        header: "Encaissement prévu",
        type: "date",
        value: (r) => r.dueDate,
        cell: (r) =>
          r.dueDate ? (
            <span className={cn("tnum", r.status === "en_attente" && r.dueDate <= today && "font-medium text-due")}>
              {r.dueDate.split("-").reverse().join("/")}
              {r.status === "en_attente" ? <span className="ml-1.5 text-[12px] text-muted">{relativeDays(r.dueDate, today)}</span> : null}
            </span>
          ) : (
            <span className="text-faint">—</span>
          ),
        width: 190,
        mobile: "subtitle",
      },
      { id: "client", header: "Client", type: "text", value: (r) => r.clientName, width: 200, mobile: "title" },
      { id: "amount", header: "Montant", type: "money", value: (r) => r.amount, cell: (r) => <span className={cn("tnum font-semibold", r.status === "rejete" && "text-muted line-through")}>{money(r.amount)}</span>, width: 130, mobile: "amount", total: true },
      { id: "method", header: "Type", type: "enum", value: (r) => r.method, options: PAYMENT_METHODS.filter((m) => m.value === "cheque" || m.value === "traite"), width: 100 },
      { id: "reference", header: "Numéro", type: "text", value: (r) => r.reference, width: 130, mobile: "subtitle" },
      { id: "bank", header: "Banque", type: "enum", value: (r) => r.bank, width: 110 },
      { id: "status", header: "État", type: "enum", value: (r) => r.status, options: PAYMENT_STATUS, cell: (r) => <Badge tone={toneOf(PAYMENT_STATUS, r.status)}>{labelOf(PAYMENT_STATUS, r.status)}</Badge>, width: 130, mobile: "badge" },
      { id: "date", header: "Reçu le", type: "date", value: (r) => r.date, width: 120 },
      { id: "order", header: "Commande", type: "text", value: (r) => r.orderNumber, width: 140, hidden: true },
    ],
    [today],
  );

  const creditCols = React.useMemo<Column<CreditRow>[]>(
    () => [
      { id: "number", header: "N°", type: "text", value: (r) => r.number, width: 130 },
      { id: "date", header: "Date", type: "date", value: (r) => r.date, width: 120, mobile: "subtitle" },
      { id: "client", header: "Client", type: "text", value: (r) => r.clientName, width: 220, mobile: "title" },
      { id: "amount", header: "Montant", type: "money", value: (r) => r.amount, width: 130, mobile: "amount", total: true },
      { id: "reason", header: "Motif", type: "enum", value: (r) => r.reason, width: 170, mobile: "subtitle" },
      { id: "order", header: "Commande", type: "text", value: (r) => r.orderNumber, width: 140 },
      { id: "items", header: "Produits", type: "text", value: (r) => r.lines.map((l) => `${l.units} × ${l.productName}`).join(", "), width: 240 },
      { id: "restock", header: "Remis en stock", type: "boolean", value: (r) => r.restock && r.lines.length > 0, width: 130, hidden: true },
    ],
    [],
  );

  const payPresets = React.useMemo<Preset<PaymentRow>[]>(
    () => [
      { id: "month", label: "Ce mois", test: (r) => r.date.startsWith(month) },
      { id: "cash", label: "Espèces", test: (r) => r.method === "especes" },
      { id: "pending", label: "À encaisser", test: (r) => r.status === "en_attente" },
    ],
    [month],
  );
  const chequePresets = React.useMemo<Preset<PaymentRow>[]>(
    () => [
      { id: "pending", label: "À encaisser", test: (r) => r.status === "en_attente" },
      { id: "due", label: "À déposer maintenant", test: (r) => r.status === "en_attente" && !!r.dueDate && r.dueDate <= today },
      { id: "rejected", label: "Rejetés", test: (r) => r.status === "rejete" },
    ],
    [today],
  );

  const bulkStatus = (sel: PaymentRow[], clear: () => void) => (
    <>
      <BulkButton
        icon={<CheckCheck />}
        label="Encaissés"
        onClick={async () => {
          if (report(await setPaymentStatus(sel.map((s) => s.id), "encaisse"))) {
            mutated();
            clear();
          }
        }}
      />
      <BulkButton
        icon={<Ban />}
        label="Rejetés"
        onClick={async () => {
          if (report(await setPaymentStatus(sel.map((s) => s.id), "rejete"))) {
            mutated();
            clear();
          }
        }}
      />
    </>
  );

  return (
    <>
      <PageHeader
        title="Encaissements"
        description={
          <>
            {money(collectedMonth)} encaissés ce mois
            {pending.length ? (
              <>
                , <span className="font-medium text-due">{money(pending.reduce((n, p) => n + p.amount, 0))} en chèques et traites à encaisser</span>
              </>
            ) : null}
          </>
        }
        actions={
          tab === "credits" ? (
            <Button variant="primary" onClick={() => open(spec("credit-form"))}>
              <Plus /> Nouvel avoir
            </Button>
          ) : (
            <Button variant="primary" onClick={() => open(spec("payment-form"))}>
              <Plus /> Nouveau versement
            </Button>
          )
        }
      />
      <div className="mb-4 border-b border-rule">
        <div className="-mb-px flex gap-1 overflow-x-auto">
          {(
            [
              ["payments", "Versements", payments.length],
              ["cheques", "Chèques et traites", pending.length],
              ["credits", "Avoirs", credits.length],
            ] as const
          ).map(([v, label, n]) => (
            <button
              key={v}
              type="button"
              onClick={() => setTabUrl(v)}
              className={cn(
                "flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium",
                tab === v ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {label}
              <span className={cn("tnum text-[12px]", v === "cheques" && n ? "font-semibold text-due" : "text-faint")}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === "payments" ? (
        <DataTable
          key="payments"
          tableId="payments"
          title="Versements"
          rows={payments}
          columns={payCols}
          presets={payPresets}
          defaultSort={{ col: "date", dir: "desc" }}
          onOpen={(r) => open(spec("payment-form", r.id))}
          entity="payment"
          customEntity="payment"
          searchPlaceholder="Client, n° de chèque…"
          bulk={bulkStatus}
          importer={{
            entity: "payment",
            title: "Versements",
            help: "Le client doit déjà exister (même nom). Le mode peut être : espèces, chèque, traite ou virement.",
            fields: [
              { key: "client", label: "Client", required: true, aliases: ["magasin"], example: "Supérette El Amel" },
              { key: "date", label: "Date", example: "15/12/2026" },
              { key: "amount", label: "Montant", required: true, aliases: ["somme", "versement"], example: 25000 },
              { key: "method", label: "Mode", aliases: ["mode de paiement", "type"], example: "espèces" },
              { key: "reference", label: "N° chèque", aliases: ["numero", "reference"] },
              { key: "bank", label: "Banque" },
              { key: "dueDate", label: "Échéance", aliases: ["echeance", "date d'encaissement"] },
              { key: "notes", label: "Note" },
            ],
          }}
          empty={<Empty icon={<Banknote />} title="Aucun versement" text="Enregistrez ici chaque paiement reçu : espèces, chèque, traite ou virement." action={<Button variant="primary" onClick={() => open(spec("payment-form"))}><Plus /> Nouveau versement</Button>} />}
        />
      ) : tab === "cheques" ? (
        <DataTable
          key="cheques"
          tableId="cheques"
          title="Chèques et traites"
          rows={cheques}
          columns={chequeCols}
          presets={chequePresets}
          defaultSort={{ col: "dueDate", dir: "asc" }}
          onOpen={(r) => open(spec("payment-form", r.id))}
          entity="payment"
          searchPlaceholder="Client, numéro, banque…"
          bulk={bulkStatus}
          empty={<Empty icon={<Banknote />} title="Aucun chèque ni traite" text="Quand vous enregistrez un versement par chèque ou traite avec sa date d'encaissement, il apparaît ici jusqu'à ce qu'il soit encaissé." />}
        />
      ) : (
        <DataTable
          key="credits"
          tableId="credits"
          title="Avoirs"
          rows={credits}
          columns={creditCols}
          defaultSort={{ col: "date", dir: "desc" }}
          onOpen={(r) => open(spec("credit-form", r.id))}
          entity="credit"
          searchPlaceholder="Client, motif…"
          empty={<Empty icon={<Undo2 />} title="Aucun avoir" text="Un avoir enregistre un retour de marchandise ou un geste commercial et réduit ce que le client doit." action={<Button variant="primary" onClick={() => open(spec("credit-form"))}><Plus /> Nouvel avoir</Button>} />}
        />
      )}
    </>
  );
}

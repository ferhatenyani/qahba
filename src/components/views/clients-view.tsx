"use client";

import * as React from "react";
import { CalendarPlus, Plus, Store, Tag as TagIcon } from "lucide-react";
import { Amount, Badge, Button, Empty, Field } from "@/components/ui/core";
import { Dialog } from "@/components/ui/overlay";
import { DatePicker, TagInput } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { addTag, planVisits } from "@/server/actions";
import { addDays, date as fmtDate, money, todayISO } from "@/lib/format";
import type { ClientRow } from "@/lib/types";

export function ClientsView({ rows }: { rows: ClientRow[] }) {
  const { open, lookups, mutated } = useApp();
  const [tagFor, setTagFor] = React.useState<number[] | null>(null);
  const [tags, setTags] = React.useState<string[]>([]);
  const [visitFor, setVisitFor] = React.useState<number[] | null>(null);
  const [visitDate, setVisitDate] = React.useState<string | null>(addDays(todayISO(), 1));
  const today = lookups.today;
  const since30 = addDays(today, -30);

  const columns = React.useMemo<Column<ClientRow>[]>(
    () => [
      { id: "name", header: "Client", type: "text", value: (r) => r.name, width: 230, mobile: "title" },
      {
        id: "balance",
        header: "Solde dû",
        type: "money",
        value: (r) => r.balance,
        cell: (r) => (Math.abs(r.balance) > 0.005 ? <Amount value={r.balance} tone="auto" strong /> : <span className="text-faint">0</span>),
        width: 140,
        mobile: "amount",
        total: true,
      },
      {
        id: "overdue",
        header: "En retard",
        type: "money",
        value: (r) => r.overdue,
        cell: (r) => (r.overdue > 0.005 ? <span className="tnum font-medium text-debt">{money(r.overdue)}</span> : <span className="text-faint">—</span>),
        width: 130,
        total: true,
      },
      { id: "city", header: "Ville", type: "text", value: (r) => r.city, width: 140, mobile: "subtitle" },
      { id: "wilaya", header: "Wilaya", type: "enum", value: (r) => r.wilaya, width: 130 },
      { id: "chain", header: "Enseigne", type: "enum", value: (r) => r.chain, width: 130, hidden: true },
      { id: "phone", header: "Téléphone", type: "text", value: (r) => r.phone, width: 140, mobile: "subtitle" },
      { id: "tags", header: "Étiquettes", type: "tags", value: (r) => r.tags, width: 180 },
      {
        id: "state",
        header: "Situation",
        type: "enum",
        value: (r) => (r.overLimit ? "plafond" : r.overdue > 0.005 ? "retard" : r.balance > 0.005 ? "dette" : "ajour"),
        options: [
          { value: "plafond", label: "Plafond dépassé", tone: "debt" },
          { value: "retard", label: "En retard", tone: "debt" },
          { value: "dette", label: "En créance", tone: "due" },
          { value: "ajour", label: "À jour", tone: "paid" },
        ],
        width: 140,
        mobile: "badge",
      },
      { id: "orderCount", header: "Commandes", type: "number", value: (r) => r.orderCount, width: 110 },
      { id: "lastOrderDate", header: "Dernière commande", type: "date", value: (r) => r.lastOrderDate, width: 150 },
      { id: "lastVisitDate", header: "Dernière visite", type: "date", value: (r) => r.lastVisitDate, width: 140, hidden: true },
      { id: "nextVisitDate", header: "Prochaine visite", type: "date", value: (r) => r.nextVisitDate, width: 140, hidden: true },
      { id: "ordered", header: "Total commandé", type: "money", value: (r) => r.ordered, width: 140, hidden: true, total: true },
      { id: "paid", header: "Total payé", type: "money", value: (r) => r.paid, width: 130, hidden: true, total: true },
      { id: "pendingCheques", header: "Chèques à encaisser", type: "money", value: (r) => r.pendingCheques, width: 160, hidden: true, total: true },
      { id: "creditLimit", header: "Plafond", type: "money", value: (r) => r.creditLimit, width: 120, hidden: true },
      { id: "paymentTermsDays", header: "Délai (j)", type: "number", value: (r) => r.paymentTermsDays, width: 100, hidden: true },
      { id: "maxOverdueDays", header: "Retard max (j)", type: "number", value: (r) => r.maxOverdueDays || null, width: 130, hidden: true },
      { id: "address", header: "Adresse", type: "text", value: (r) => r.address, width: 200, hidden: true },
      { id: "email", header: "E-mail", type: "text", value: (r) => r.email, width: 180, hidden: true },
    ],
    [],
  );

  const presets = React.useMemo<Preset<ClientRow>[]>(
    () => [
      { id: "debt", label: "En créance", test: (r) => r.balance > 0.005 },
      { id: "late", label: "En retard", test: (r) => r.overdue > 0.005 },
      { id: "limit", label: "Plafond dépassé", test: (r) => r.overLimit },
      { id: "cheques", label: "Chèques à encaisser", test: (r) => r.pendingCheques > 0 },
      { id: "dormant", label: "Sans commande depuis 30 j", test: (r) => !r.lastOrderDate || r.lastOrderDate < since30 },
    ],
    [since30],
  );

  return (
    <>
      <PageHeader
        title="Clients"
        description={`${rows.length} magasin${rows.length > 1 ? "s" : ""}, ${money(rows.reduce((n, r) => n + Math.max(0, r.balance), 0))} à recevoir`}
        actions={
          <Button variant="primary" onClick={() => open(spec("client-form"))}>
            <Plus /> Nouveau client
          </Button>
        }
      />
      <DataTable
        tableId="clients"
        title="Clients"
        rows={rows}
        columns={columns}
        presets={presets}
        defaultSort={{ col: "name", dir: "asc" }}
        onOpen={(r) => open(spec("client", r.id))}
        entity="client"
        customEntity="client"
        searchPlaceholder="Nom, ville, téléphone…"
        preview={(r) => (
          <div className="flex flex-col gap-2">
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-[13px] text-muted">{[r.chain, r.city, r.wilaya].filter(Boolean).join(", ")}</p>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] text-muted">Solde dû</span>
              <Amount value={r.balance} tone="auto" strong className="text-lg" />
            </div>
            {r.overdue > 0 ? <Badge tone="debt">{money(r.overdue)} en retard</Badge> : null}
            <dl className="grid grid-cols-2 gap-1 text-[13px]">
              <dt className="text-muted">Commandes</dt>
              <dd className="text-right">{r.orderCount}</dd>
              <dt className="text-muted">Dernière</dt>
              <dd className="text-right">{r.lastOrderDate ? fmtDate(r.lastOrderDate) : "—"}</dd>
              {r.phone ? (
                <>
                  <dt className="text-muted">Téléphone</dt>
                  <dd className="text-right">{r.phone}</dd>
                </>
              ) : null}
            </dl>
          </div>
        )}
        bulk={(sel) => (
          <>
            <BulkButton icon={<TagIcon />} label="Étiquette" onClick={() => setTagFor(sel.map((s) => s.id))} />
            <BulkButton icon={<CalendarPlus />} label="Visite" onClick={() => setVisitFor(sel.map((s) => s.id))} />
          </>
        )}
        importer={{
          entity: "client",
          title: "Clients",
          fields: [
            { key: "name", label: "Nom", required: true, aliases: ["client", "magasin", "raison sociale"], example: "Supérette El Amel" },
            { key: "chain", label: "Enseigne", aliases: ["groupe"], example: "Indépendant" },
            { key: "phone", label: "Téléphone", aliases: ["tel", "mobile", "portable"], example: "0550 12 34 56" },
            { key: "email", label: "E-mail", aliases: ["mail", "email"] },
            { key: "city", label: "Ville", aliases: ["commune"], example: "Blida" },
            { key: "wilaya", label: "Wilaya", example: "Blida" },
            { key: "address", label: "Adresse", example: "12 rue des Martyrs" },
            { key: "tags", label: "Étiquettes", aliases: ["tags"], example: "fidèle" },
            { key: "paymentTermsDays", label: "Délai de paiement", aliases: ["delai"], example: 30 },
            { key: "discountPct", label: "Remise %", aliases: ["remise"] },
            { key: "creditLimit", label: "Plafond", aliases: ["plafond de credit"] },
            { key: "notes", label: "Notes", aliases: ["remarque"] },
          ],
        }}
        empty={<Empty icon={<Store />} title="Aucun client pour l'instant" text="Ajoutez vos magasins un par un, ou importez votre liste depuis Excel." action={<Button variant="primary" onClick={() => open(spec("client-form"))}><Plus /> Ajouter un client</Button>} />}
      />

      <Dialog
        open={!!tagFor}
        onOpenChange={(o) => !o && setTagFor(null)}
        size="sm"
        title="Ajouter une étiquette"
        description={`${tagFor?.length ?? 0} client(s) sélectionné(s)`}
        footer={
          <>
            <Button onClick={() => setTagFor(null)}>Annuler</Button>
            <Button
              variant="primary"
              disabled={!tags.length}
              onClick={async () => {
                for (const t of tags) report(await addTag(tagFor!, t));
                mutated();
                setTagFor(null);
                setTags([]);
              }}
            >
              Ajouter
            </Button>
          </>
        }
      >
        <TagInput value={tags} onChange={setTags} suggestions={lookups.tags} />
      </Dialog>

      <Dialog
        open={!!visitFor}
        onOpenChange={(o) => !o && setVisitFor(null)}
        size="sm"
        title="Planifier une visite"
        description={`${visitFor?.length ?? 0} client(s) sélectionné(s)`}
        footer={
          <>
            <Button onClick={() => setVisitFor(null)}>Annuler</Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (report(await planVisits(visitFor!, visitDate ?? todayISO()))) mutated();
                setVisitFor(null);
              }}
            >
              Planifier
            </Button>
          </>
        }
      >
        <Field label="Date">
          <DatePicker value={visitDate} onChange={setVisitDate} />
        </Field>
      </Dialog>
    </>
  );
}

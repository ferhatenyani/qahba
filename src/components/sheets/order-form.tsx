"use client";

import * as React from "react";
import { ChevronDown, UserPlus, Users } from "lucide-react";
import { spec, useData, useSheets } from "@/components/app/provider";
import { MoneyInput, amountString, amountValue } from "@/components/app/parts";
import { Button, Chips, Field, Input, Segmented, Textarea, cn } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { saveOrder } from "@/server/actions";
import { money, normalize } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import type { SheetProps } from "./host";

type PaidMode = "none" | "all" | "part";

export function OrderForm({ spec: sp, open, onClose }: SheetProps) {
  const { L } = useData();
  const { replaceTop } = useSheets();
  const editing = sp.id !== "new" ? L.orderById.get(Number(sp.id)) : undefined;
  const isEdit = sp.id !== "new";

  const presetClient = editing?.clientId ?? (sp.params.client ? Number(sp.params.client) : null);
  const [clientId, setClientId] = React.useState<number | null>(presetClient && L.clientById.has(presetClient) ? presetClient : null);
  const [newClient, setNewClient] = React.useState<{ name: string; phone: string } | null>(null);
  const [total, setTotal] = React.useState(editing ? amountString(editing.total) : "");
  const [date, setDate] = React.useState(editing?.date ?? L.today);
  const [notes, setNotes] = React.useState(editing?.notes ?? "");
  const [number, setNumber] = React.useState(editing?.number ?? "");
  const [more, setMore] = React.useState(false);
  const [paidMode, setPaidMode] = React.useState<PaidMode>("none");
  const [paidPart, setPaidPart] = React.useState("");
  const [method, setMethod] = React.useState("especes");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const options = React.useMemo(
    () =>
      L.clients.map((c) => ({
        value: String(c.id),
        label: c.name,
        sub: [c.city, c.phone].filter(Boolean).join(" · ") || undefined,
        right: c.balance > 0.005 ? <span className="tnum text-debt">{money(c.balance)}</span> : undefined,
        keywords: c.phone ?? "",
      })),
    [L.clients],
  );
  const client = clientId ? L.clientById.get(clientId) : undefined;
  const totalN = amountValue(total);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!clientId && !newClient?.name.trim()) return setError("Choisissez un client ou créez-en un.");
    if (totalN <= 0) return setError("Indiquez le montant de la commande.");
    const paidAmount = paidMode === "all" ? totalN : paidMode === "part" ? amountValue(paidPart) : 0;
    if (paidAmount > totalN + 0.005) return setError("Le montant payé dépasse le total.");
    start(async () => {
      const res = await saveOrder({
        id: editing?.id,
        clientId: newClient ? null : clientId,
        newClient: newClient ? { name: newClient.name, phone: newClient.phone } : null,
        total: totalN,
        date,
        notes,
        number: isEdit ? number : more ? number : "",
        paidNow: !isEdit && paidAmount > 0 ? { amount: paidAmount, method } : null,
      });
      if (res.ok) {
        report(res);
        if (isEdit) onClose();
        else replaceTop(spec("order", res.data!.id));
      } else setError(res.error);
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isEdit ? "Modifier la commande" : "Nouvelle commande"}
      description={isEdit && editing ? editing.number : undefined}
      footer={
        <Button type="submit" form="order-form" variant="primary" size="lg" loading={pending} className="w-full md:ml-auto md:w-auto">
          {isEdit ? "Enregistrer" : "Enregistrer la commande"}
        </Button>
      }
    >
      <form id="order-form" onSubmit={submit} className="flex flex-col gap-5 p-4 md:p-5">
        {/* Client */}
        {newClient ? (
          <div className="rounded-lg border border-accent-line bg-accent-soft/50 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-accent">
                <UserPlus className="size-4" /> Nouveau client
              </p>
              <button type="button" onClick={() => setNewClient(null)} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft">
                <Users className="size-4" /> Client existant
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <Field label="Nom du client">
                <Input autoFocus value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} placeholder="ex : Supérette Amine" />
              </Field>
              <Field label="Téléphone (facultatif)">
                <Input type="tel" inputMode="tel" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} placeholder="0550 00 00 00" />
              </Field>
            </div>
          </div>
        ) : (
          <Field label="Client">
            <Combobox
              value={clientId ? String(clientId) : null}
              onChange={(v) => setClientId(v ? Number(v) : null)}
              options={options}
              placeholder="Choisir un client…"
              searchPlaceholder="Nom ou téléphone…"
              emptyText="Aucun client trouvé"
              footer={(close, q) => {
                const exact = q.trim() && L.clients.some((c) => normalize(c.name) === normalize(q));
                return (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setNewClient({ name: exact ? "" : q.trim(), phone: "" });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-[15px] font-medium text-accent hover:bg-accent-soft md:py-2 md:text-sm"
                  >
                    <UserPlus className="size-4" />
                    {q.trim() && !exact ? `Créer le client « ${q.trim()} »` : "Créer un nouveau client"}
                  </button>
                );
              }}
            />
            {client && client.balance > 0.005 ? (
              <p className="text-[13px] text-muted">
                Doit déjà <span className="tnum font-semibold text-debt">{money(client.balance)}</span>
                {client.oldDebt > 0.005 ? <> dont {money(client.oldDebt)} d&apos;anciennes créances</> : null}.
              </p>
            ) : null}
          </Field>
        )}

        <Field label="Montant total">
          <MoneyInput value={total} onChange={setTotal} size="lg" autoFocus={isEdit ? false : !!clientId} />
        </Field>

        <Field label="Date">
          <DatePicker value={date} onChange={(v) => setDate(v ?? L.today)} />
        </Field>

        <Field label="Détails (facultatif)" hint="Ce qui a été commandé, une remarque…">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="ex : 20 cartons lave-sol, 10 shampoing" />
        </Field>

        {!isEdit ? (
          <div className="flex flex-col gap-3 rounded-lg border border-rule p-4">
            <p className="text-[14px] font-medium text-ink-2 md:text-[13px]">Le client a-t-il déjà payé ?</p>
            <Segmented
              value={paidMode}
              onChange={setPaidMode}
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
              options={[
                { value: "none", label: "Non" },
                { value: "all", label: "Tout" },
                { value: "part", label: "Une partie" },
              ]}
            />
            {paidMode === "part" ? (
              <Field label="Montant payé">
                <MoneyInput value={paidPart} onChange={setPaidPart} autoFocus />
              </Field>
            ) : null}
            {paidMode !== "none" ? (
              <>
                <Chips value={method} onChange={setMethod} options={PAYMENT_METHODS} />
                {totalN > 0 ? (
                  <p className="tnum text-[13px] text-muted">
                    Reste à payer après enregistrement :{" "}
                    <span className="font-semibold text-ink">{money(Math.max(0, totalN - (paidMode === "all" ? totalN : amountValue(paidPart))))}</span>
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {isEdit ? (
          <Field label="N° de commande">
            <Input value={number} onChange={(e) => setNumber(e.target.value)} />
          </Field>
        ) : (
          <div>
            <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink md:text-[13px]">
              <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} /> Plus d&apos;options
            </button>
            {more ? (
              <Field label="N° de commande" hint="Laissez vide pour un numéro automatique." className="rise mt-3">
                <Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Automatique" />
              </Field>
            ) : null}
          </div>
        )}

        {editing && editing.paid > totalN + 0.005 && totalN > 0 ? (
          <p className="rounded-md bg-due-soft px-3 py-2 text-[13px] text-due">
            Le client a déjà payé {money(editing.paid)} sur cette commande. Le surplus sera reporté sur ses autres commandes.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-md bg-debt-soft px-3 py-2.5 text-[14px] text-debt">
            {error}
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}

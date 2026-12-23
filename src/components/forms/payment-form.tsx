"use client";

import * as React from "react";
import { Field, Input, NumberInput, Segmented, Textarea, toNumber } from "@/components/ui/core";
import { Drawer, Select } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { useApp } from "@/components/app/provider";
import { getRecord, savePayment } from "@/server/actions";
import { addDays, date as fmtDate, money, todayISO } from "@/lib/format";
import { PAYMENT_STATUS } from "@/lib/labels";
import type { PaymentMethod, PaymentStatus } from "@/db/schema";
import type { Custom, PaymentRow } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { CustomFields, FormFooter, Section } from "./form-parts";

const AUTO = "auto";

export function PaymentForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, close } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [loading, setLoading] = React.useState(!isNew);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [clientId, setClientId] = React.useState<string | null>(sp.params.client ?? null);
  const [orderId, setOrderId] = React.useState<string>(sp.params.order ?? AUTO);
  const [amount, setAmount] = React.useState(sp.params.amount ?? "");
  const [date, setDate] = React.useState<string | null>(todayISO());
  const [method, setMethod] = React.useState<PaymentMethod>("especes");
  const [status, setStatus] = React.useState<PaymentStatus>("encaisse");
  const [reference, setReference] = React.useState("");
  const [bank, setBank] = React.useState("");
  const [dueDate, setDueDate] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState("");
  const [custom, setCustom] = React.useState<Custom>({});
  const [statusTouched, setStatusTouched] = React.useState(false);

  React.useEffect(() => {
    if (isNew) return;
    getRecord("payment", Number(sp.id)).then((r) => {
      const p = r as PaymentRow | null;
      if (p) {
        setClientId(String(p.clientId));
        setOrderId(p.orderId ? String(p.orderId) : AUTO);
        setAmount(String(p.amount));
        setDate(p.date);
        setMethod(p.method);
        setStatus(p.status);
        setStatusTouched(true);
        setReference(p.reference ?? "");
        setBank(p.bank ?? "");
        setDueDate(p.dueDate);
        setNotes(p.notes ?? "");
        setCustom(p.custom ?? {});
      }
      setLoading(false);
    });
  }, [isNew, sp.id]);

  const deferred = method === "cheque" || method === "traite";
  React.useEffect(() => {
    if (!statusTouched) setStatus(deferred ? "en_attente" : "encaisse");
  }, [deferred, statusTouched]);

  const client = lookups.clients.find((c) => String(c.id) === clientId);
  const openOrders = lookups.orders.filter((o) => String(o.clientId) === clientId && (o.balance > 0.005 || String(o.id) === orderId) && o.status !== "annulee");
  const order = lookups.orders.find((o) => String(o.id) === orderId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return setError("Choisissez un client.");
    if (toNumber(amount) <= 0) return setError("Indiquez un montant.");
    setSaving(true);
    const res = await savePayment({
      id: isNew ? undefined : Number(sp.id),
      clientId: Number(clientId),
      orderId: orderId === AUTO ? null : Number(orderId),
      date: date ?? todayISO(),
      amount: toNumber(amount),
      method,
      status,
      reference,
      bank,
      dueDate,
      notes,
      custom,
    });
    setSaving(false);
    if (report(res)) {
      mutated();
      close();
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isNew ? "Nouveau versement" : "Versement"}
      description={client ? client.name : undefined}
      footer={
        <FormFooter
          formId={formId}
          onCancel={onClose}
          saving={saving}
          submitLabel={isNew ? "Enregistrer le versement" : "Enregistrer"}
          deleteEntity={isNew ? undefined : "payment"}
          deleteId={isNew ? undefined : Number(sp.id)}
          onDeleted={close}
        />
      }
    >
      {loading ? (
        <Loading />
      ) : (
        <form id={formId} onSubmit={submit}>
          <Section>
            <Field label="Client">
              <Combobox
                autoOpen={isNew && !clientId}
                value={clientId}
                onChange={(v) => {
                  setClientId(v);
                  setOrderId(AUTO);
                }}
                placeholder="Choisir un client"
                options={lookups.clients.map((c) => ({ value: String(c.id), label: c.name, sub: c.city ?? undefined, right: c.balance > 0.005 ? <span className="tnum text-debt">{money(c.balance)}</span> : null }))}
              />
            </Field>
            {clientId ? (
              <Field label="Affecter à" hint={orderId === AUTO ? "Le montant solde d'abord les commandes les plus anciennes." : undefined}>
                <Select
                  value={orderId}
                  onChange={setOrderId}
                  options={[
                    { value: AUTO, label: "Répartition automatique" },
                    ...openOrders.map((o) => ({ value: String(o.id), label: `${o.number}, ${fmtDate(o.date)} (reste ${money(o.balance)})` })),
                  ]}
                />
              </Field>
            ) : null}
            <Field label="Montant" error={error}>
              <NumberInput autoFocus={!!clientId && isNew} value={amount} onChange={(v) => { setAmount(v); setError(null); }} suffix="DA" inputClassName="h-12 text-[20px] font-semibold md:h-11 md:text-[18px]" />
            </Field>
            {client && isNew ? (
              <div className="-mt-2 flex flex-wrap gap-1.5">
                {order && order.balance > 0.005 ? (
                  <button type="button" onClick={() => setAmount(String(order.balance))} className="h-7 rounded-[6px] border border-rule px-2 text-[12px] font-medium hover:bg-surface">
                    Reste de la commande : {money(order.balance)}
                  </button>
                ) : null}
                {client.balance > 0.005 ? (
                  <button type="button" onClick={() => setAmount(String(client.balance))} className="h-7 rounded-[6px] border border-rule px-2 text-[12px] font-medium hover:bg-surface">
                    Solde total : {money(client.balance)}
                  </button>
                ) : null}
              </div>
            ) : null}
            <Field label="Mode de paiement">
              <Segmented
                value={method}
                onChange={setMethod}
                options={[
                  { value: "especes", label: "Espèces" },
                  { value: "cheque", label: "Chèque" },
                  { value: "traite", label: "Traite" },
                  { value: "virement", label: "Virement" },
                ]}
              />
            </Field>
            <Field label="Date de réception">
              <DatePicker value={date} onChange={setDate} />
            </Field>
          </Section>
          {deferred ? (
            <Section title={method === "cheque" ? "Chèque" : "Traite"}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Numéro">
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} />
                </Field>
                <Field label="Banque">
                  <Input value={bank} onChange={(e) => setBank(e.target.value)} placeholder="Ex. BNA, CPA, BADR" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date d'encaissement prévue">
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    clearable
                    quick={[
                      { label: "+30 j", value: addDays(date ?? todayISO(), 30) },
                      { label: "+60 j", value: addDays(date ?? todayISO(), 60) },
                      { label: "+90 j", value: addDays(date ?? todayISO(), 90) },
                    ]}
                  />
                </Field>
                <Field label="État">
                  <Select
                    value={status}
                    onChange={(v) => {
                      setStatus(v as PaymentStatus);
                      setStatusTouched(true);
                    }}
                    options={PAYMENT_STATUS}
                  />
                </Field>
              </div>
              {status === "rejete" ? <p className="text-[13px] text-debt">Un chèque ou une traite rejeté(e) ne compte plus comme payé : la dette du client est rétablie.</p> : null}
            </Section>
          ) : null}
          <Section>
            <Field label="Note">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <CustomFields entity="payment" value={custom} onChange={setCustom} />
          </Section>
        </form>
      )}
    </Drawer>
  );
}

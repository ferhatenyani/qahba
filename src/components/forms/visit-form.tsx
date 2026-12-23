"use client";

import * as React from "react";
import { ClipboardList } from "lucide-react";
import { Button, Field, Segmented, Textarea } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox, DatePicker, MultiPick } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { spec, useApp } from "@/components/app/provider";
import { getRecord, planVisits, saveVisit } from "@/server/actions";
import { addDays, money, todayISO } from "@/lib/format";
import type { VisitStatus } from "@/db/schema";
import type { VisitRow } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { FormFooter, Section } from "./form-parts";

export function VisitForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, close, open: openDrawer } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [loading, setLoading] = React.useState(!isNew);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [clientIds, setClientIds] = React.useState<string[]>(sp.params.client ? [sp.params.client] : []);
  const [date, setDate] = React.useState<string | null>(sp.params.date ?? todayISO());
  const [status, setStatus] = React.useState<VisitStatus>("prevue");
  const [notes, setNotes] = React.useState("");

  React.useEffect(() => {
    if (isNew) return;
    getRecord("visit", Number(sp.id)).then((r) => {
      const v = r as VisitRow | null;
      if (v) {
        setClientIds([String(v.clientId)]);
        setDate(v.date);
        setStatus(v.status);
        setNotes(v.notes ?? "");
      }
      setLoading(false);
    });
  }, [isNew, sp.id]);

  const options = lookups.clients.map((c) => ({ value: String(c.id), label: c.name, sub: [c.city, c.balance > 0.005 ? `doit ${money(c.balance)}` : null].filter(Boolean).join(", ") || undefined }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientIds.length) return setError("Choisissez au moins un client.");
    setSaving(true);
    const res =
      isNew && clientIds.length > 1
        ? await planVisits(clientIds.map(Number), date ?? todayISO())
        : await saveVisit({ id: isNew ? undefined : Number(sp.id), clientId: Number(clientIds[0]), date: date ?? todayISO(), status, notes });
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
      width="sm"
      title={isNew ? "Planifier une visite" : "Visite"}
      footer={
        <FormFooter
          formId={formId}
          onCancel={onClose}
          saving={saving}
          submitLabel={isNew ? (clientIds.length > 1 ? `Planifier ${clientIds.length} visites` : "Planifier") : "Enregistrer"}
          deleteEntity={isNew ? undefined : "visit"}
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
            {isNew ? (
              <Field label="Clients à visiter" hint="Vous pouvez en choisir plusieurs pour préparer une tournée." error={error}>
                <MultiPick values={clientIds} onChange={(v) => { setClientIds(v); setError(null); }} options={options} placeholder="Choisir des clients" />
              </Field>
            ) : (
              <Field label="Client">
                <Combobox value={clientIds[0] ?? null} onChange={(v) => setClientIds(v ? [v] : [])} options={options} />
              </Field>
            )}
            <Field label="Date">
              <DatePicker
                value={date}
                onChange={setDate}
                quick={[
                  { label: "Aujourd'hui", value: todayISO() },
                  { label: "Demain", value: addDays(todayISO(), 1) },
                  { label: "Dans 7 jours", value: addDays(todayISO(), 7) },
                ]}
              />
            </Field>
            {!isNew || clientIds.length <= 1 ? (
              <>
                {!isNew ? (
                  <Field label="État">
                    <Segmented
                      value={status}
                      onChange={setStatus}
                      options={[
                        { value: "prevue", label: "Prévue" },
                        { value: "faite", label: "Faite" },
                        { value: "annulee", label: "Annulée" },
                      ]}
                    />
                  </Field>
                ) : null}
                <Field label="Note">
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. Présenter la nouvelle javel, relancer la créance" />
                </Field>
              </>
            ) : null}
            {!isNew && clientIds[0] ? (
              <Button className="self-start" onClick={() => openDrawer(spec("order-form", "new", { client: clientIds[0] }))}>
                <ClipboardList /> Prendre une commande
              </Button>
            ) : null}
          </Section>
        </form>
      )}
    </Drawer>
  );
}

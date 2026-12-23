"use client";

import * as React from "react";
import { Field, Input, NumberInput, toNumber } from "@/components/ui/core";
import { Drawer, Select } from "@/components/ui/overlay";
import { DatePicker } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { useApp, useDetail } from "@/components/app/provider";
import { getRecord, saveExpense } from "@/server/actions";
import { EXPENSE_CATEGORIES } from "@/lib/labels";
import { todayISO } from "@/lib/format";
import type { Custom, ExpenseRow } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading, Photos } from "@/components/drawers/parts";
import { CustomFields, FormFooter, Section } from "./form-parts";

type ExpenseRecord = ExpenseRow & { files: { id: number; url: string; name: string }[] };

export function ExpenseForm({ spec: sp, open, onClose }: DrawerProps) {
  const { mutated, close, replaceTop } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const { data, loading } = useDetail<ExpenseRecord | null>(
    () => (isNew ? Promise.resolve(null) : (getRecord("expense", Number(sp.id)) as Promise<ExpenseRecord | null>)),
    [sp.id],
  );
  const [s, setS] = React.useState({ date: todayISO() as string | null, category: "Carburant", amount: "", description: "", custom: {} as Custom });
  const [init, setInit] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (data && !init) {
      setS({ date: data.date, category: data.category, amount: String(data.amount), description: data.description ?? "", custom: data.custom ?? {} });
      setInit(true);
    }
  }, [data, init]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (toNumber(s.amount) <= 0) return setError("Indiquez un montant.");
    setSaving(true);
    const res = await saveExpense({ id: isNew ? undefined : Number(sp.id), ...s, date: s.date ?? todayISO() });
    setSaving(false);
    if (report(res) && res.ok) {
      mutated();
      if (isNew) replaceTop(`expense-form:${res.data!.id}`);
      else close();
    }
  };

  const cats = [...new Set([...EXPENSE_CATEGORIES, s.category])];

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isNew ? "Nouvelle dépense" : "Dépense"}
      width="sm"
      footer={<FormFooter formId={formId} onCancel={onClose} saving={saving} submitLabel={isNew ? "Ajouter la dépense" : "Enregistrer"} deleteEntity={isNew ? undefined : "expense"} deleteId={isNew ? undefined : Number(sp.id)} onDeleted={close} />}
    >
      {!isNew && loading && !data ? (
        <Loading />
      ) : (
        <form id={formId} onSubmit={submit}>
          <Section>
            <Field label="Montant" error={error}>
              <NumberInput autoFocus={isNew} value={s.amount} onChange={(v) => { setS({ ...s, amount: v }); setError(null); }} suffix="DA" inputClassName="h-12 text-[20px] font-semibold md:h-11 md:text-[18px]" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Catégorie">
                <Select value={s.category} onChange={(v) => setS({ ...s, category: v })} options={cats.map((c) => ({ value: c, label: c }))} />
              </Field>
              <Field label="Date">
                <DatePicker value={s.date} onChange={(v) => setS({ ...s, date: v })} />
              </Field>
            </div>
            <Field label="Description">
              <Input value={s.description} onChange={(e) => setS({ ...s, description: e.target.value })} placeholder="Ex. Plein gasoil, tournée Blida" />
            </Field>
            <CustomFields entity="expense" value={s.custom} onChange={(custom) => setS({ ...s, custom })} />
          </Section>
          {!isNew && data ? (
            <Section title="Justificatifs">
              <div className="-mx-4 md:-mx-5">
                <Photos entity="expense" entityId={data.id} files={data.files} />
              </div>
            </Section>
          ) : isNew ? (
            <p className="px-5 pb-5 text-[13px] text-muted">Vous pourrez ajouter la photo du ticket après l&apos;enregistrement.</p>
          ) : null}
        </form>
      )}
    </Drawer>
  );
}

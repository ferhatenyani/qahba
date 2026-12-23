"use client";

import * as React from "react";
import { Field, Input, NumberInput, Textarea } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox, TagInput } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { spec, useApp } from "@/components/app/provider";
import { getClientDetail, saveClient } from "@/server/actions";
import { WILAYAS } from "@/lib/labels";
import type { Custom } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { CustomFields, FormFooter, Section } from "./form-parts";

type S = {
  name: string;
  chain: string;
  phone: string;
  email: string;
  city: string;
  wilaya: string;
  address: string;
  mapsUrl: string;
  tags: string[];
  paymentTermsDays: string;
  discountPct: string;
  creditLimit: string;
  notes: string;
  custom: Custom;
};

const EMPTY: S = { name: "", chain: "", phone: "", email: "", city: "", wilaya: "", address: "", mapsUrl: "", tags: [], paymentTermsDays: "", discountPct: "", creditLimit: "", notes: "", custom: {} };

export function ClientForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, replaceTop, close } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [s, setS] = React.useState<S>(EMPTY);
  const [loading, setLoading] = React.useState(!isNew);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));

  React.useEffect(() => {
    if (isNew) return;
    getClientDetail(Number(sp.id)).then((d) => {
      if (d) {
        const c = d.client;
        setS({
          name: c.name,
          chain: c.chain ?? "",
          phone: c.phone ?? "",
          email: c.email ?? "",
          city: c.city ?? "",
          wilaya: c.wilaya ?? "",
          address: c.address ?? "",
          mapsUrl: c.mapsUrl ?? "",
          tags: c.tags,
          paymentTermsDays: c.paymentTermsDays != null ? String(c.paymentTermsDays) : "",
          discountPct: c.discountPct ? String(c.discountPct) : "",
          creditLimit: c.creditLimit != null ? String(c.creditLimit) : "",
          notes: c.notes ?? "",
          custom: c.custom ?? {},
        });
      }
      setLoading(false);
    });
  }, [isNew, sp.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s.name.trim()) return setError("Le nom du client est obligatoire.");
    setSaving(true);
    const res = await saveClient({ id: isNew ? undefined : Number(sp.id), ...s });
    setSaving(false);
    if (report(res) && res.ok) {
      mutated();
      if (isNew) replaceTop(spec("client", res.data!.id));
      else close();
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isNew ? "Nouveau client" : "Modifier le client"}
      footer={<FormFooter formId={formId} onCancel={onClose} saving={saving} submitLabel={isNew ? "Ajouter le client" : "Enregistrer"} />}
    >
      {loading ? (
        <Loading />
      ) : (
        <form id={formId} onSubmit={submit}>
          <Section>
            <Field label="Nom du magasin" error={error}>
              <Input autoFocus={isNew} value={s.name} onChange={(e) => { set({ name: e.target.value }); setError(null); }} placeholder="Ex. Supérette El Amel" />
            </Field>
            <Field label="Enseigne ou groupe">
              <Input value={s.chain} onChange={(e) => set({ chain: e.target.value })} placeholder="Ex. Uno, Ardis, indépendant" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Téléphone">
                <Input type="tel" inputMode="tel" value={s.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="0550 00 00 00" />
              </Field>
              <Field label="E-mail">
                <Input type="email" value={s.email} onChange={(e) => set({ email: e.target.value })} />
              </Field>
            </div>
          </Section>
          <Section title="Adresse">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ville">
                <Input value={s.city} onChange={(e) => set({ city: e.target.value })} list={undefined} />
              </Field>
              <Field label="Wilaya">
                <Combobox value={s.wilaya || null} onChange={(v) => set({ wilaya: v ?? "" })} clearable options={WILAYAS.map((w) => ({ value: w, label: w }))} placeholder="Choisir" />
              </Field>
            </div>
            <Field label="Adresse">
              <Input value={s.address} onChange={(e) => set({ address: e.target.value })} placeholder="Rue, quartier" />
            </Field>
            <Field label="Lien Google Maps" hint="Facultatif. Sans lien, l'itinéraire utilise l'adresse.">
              <Input value={s.mapsUrl} onChange={(e) => set({ mapsUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" />
            </Field>
          </Section>
          <Section title="Conditions de paiement">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Délai (jours)">
                <NumberInput value={s.paymentTermsDays} onChange={(v) => set({ paymentTermsDays: v })} placeholder={String(lookups.settings.defaultTermsDays)} />
              </Field>
              <Field label="Remise habituelle">
                <NumberInput value={s.discountPct} onChange={(v) => set({ discountPct: v })} suffix="%" placeholder="0" />
              </Field>
              <Field label="Plafond de crédit">
                <NumberInput value={s.creditLimit} onChange={(v) => set({ creditLimit: v })} suffix="DA" placeholder="Aucun" />
              </Field>
            </div>
          </Section>
          <Section title="Classement">
            <Field label="Étiquettes" hint="Ex. grossiste, fidèle, à relancer. Elles servent à filtrer.">
              <TagInput value={s.tags} onChange={(tags) => set({ tags })} suggestions={lookups.tags} />
            </Field>
            <Field label="Notes">
              <Textarea value={s.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Horaires de réception, habitudes…" />
            </Field>
            <CustomFields entity="client" value={s.custom} onChange={(custom) => set({ custom })} />
          </Section>
        </form>
      )}
    </Drawer>
  );
}

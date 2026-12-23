"use client";

import * as React from "react";
import { Field, Input, NumberInput, Switch, toNumber } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { spec, useApp } from "@/components/app/provider";
import { getProductDetail, saveProduct } from "@/server/actions";
import { money } from "@/lib/format";
import type { Custom } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { CustomFields, FormFooter, Section } from "./form-parts";

type S = {
  name: string;
  ref: string;
  category: string;
  unitLabel: string;
  unitsPerCarton: string;
  unitPrice: string;
  costPrice: string;
  commissionRate: string;
  lowStockUnits: string;
  initialStock: string;
  active: boolean;
  custom: Custom;
};

export function ProductForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, replaceTop, close } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [s, setS] = React.useState<S>({ name: "", ref: "", category: "", unitLabel: "", unitsPerCarton: "", unitPrice: "", costPrice: "", commissionRate: "", lowStockUnits: "", initialStock: "", active: true, custom: {} });
  const [loading, setLoading] = React.useState(!isNew);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));

  React.useEffect(() => {
    if (isNew) return;
    getProductDetail(Number(sp.id)).then((d) => {
      if (d) {
        const p = d.product;
        setS({
          name: p.name,
          ref: p.ref ?? "",
          category: p.category ?? "",
          unitLabel: p.unitLabel ?? "",
          unitsPerCarton: String(p.unitsPerCarton),
          unitPrice: String(p.unitPrice),
          costPrice: p.costPrice != null ? String(p.costPrice) : "",
          commissionRate: p.commissionRate != null ? String(p.commissionRate) : "",
          lowStockUnits: p.lowStockUnits ? String(p.lowStockUnits) : "",
          initialStock: "",
          active: p.active,
          custom: p.custom ?? {},
        });
      }
      setLoading(false);
    });
  }, [isNew, sp.id]);

  const per = Math.max(1, Math.round(toNumber(s.unitsPerCarton, 1)));
  const margin = s.costPrice && s.unitPrice ? toNumber(s.unitPrice) - toNumber(s.costPrice) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s.name.trim()) return setError("Le nom du produit est obligatoire.");
    setSaving(true);
    const res = await saveProduct({ id: isNew ? undefined : Number(sp.id), ...s, initialStock: toNumber(s.initialStock) * 1 });
    setSaving(false);
    if (report(res) && res.ok) {
      mutated();
      if (isNew) replaceTop(spec("product", res.data!.id));
      else close();
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isNew ? "Nouveau produit" : "Modifier le produit"}
      footer={<FormFooter formId={formId} onCancel={onClose} saving={saving} submitLabel={isNew ? "Ajouter le produit" : "Enregistrer"} />}
    >
      {loading ? (
        <Loading />
      ) : (
        <form id={formId} onSubmit={submit}>
          <Section>
            <Field label="Nom" error={error}>
              <Input autoFocus={isNew} value={s.name} onChange={(e) => { set({ name: e.target.value }); setError(null); }} placeholder="Ex. Lave-sol citron" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Référence">
                <Input value={s.ref} onChange={(e) => set({ ref: e.target.value })} placeholder="Ex. LS-1L-CIT" />
              </Field>
              <Field label="Contenance">
                <Input value={s.unitLabel} onChange={(e) => set({ unitLabel: e.target.value })} placeholder="Ex. 1 L, 750 ml" />
              </Field>
            </div>
            <Field label="Catégorie">
              <Combobox
                value={s.category || null}
                onChange={(v) => set({ category: v ?? "" })}
                clearable
                options={[...new Set([...lookups.categories, ...(s.category ? [s.category] : [])])].map((c) => ({ value: c, label: c }))}
                placeholder="Ex. Lave-sol, Shampoing, Javel"
                footer={(closeIt, q) =>
                  q && !lookups.categories.includes(q) ? (
                    <button type="button" onClick={() => { set({ category: q }); closeIt(); }} className="w-full rounded-[6px] px-2.5 py-2 text-left text-sm text-accent hover:bg-accent-soft">
                      Créer la catégorie « {q} »
                    </button>
                  ) : null
                }
              />
            </Field>
          </Section>
          <Section title="Prix et conditionnement">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Unités par carton">
                <NumberInput value={s.unitsPerCarton} onChange={(v) => set({ unitsPerCarton: v })} placeholder="1" />
              </Field>
              <Field label="Prix de vente unitaire" hint={per > 1 && s.unitPrice ? `Carton : ${money(toNumber(s.unitPrice) * per)}` : undefined}>
                <NumberInput value={s.unitPrice} onChange={(v) => set({ unitPrice: v })} suffix="DA" />
              </Field>
              <Field label="Prix d'achat unitaire" hint={margin != null ? `Marge : ${money(margin)} par unité` : "Facultatif"}>
                <NumberInput value={s.costPrice} onChange={(v) => set({ costPrice: v })} suffix="DA" />
              </Field>
              <Field label="Commission" hint={`Vide : taux par défaut (${lookups.settings.defaultCommission} %)`}>
                <NumberInput value={s.commissionRate} onChange={(v) => set({ commissionRate: v })} suffix="%" />
              </Field>
            </div>
          </Section>
          <Section title="Stock">
            <div className="grid grid-cols-2 gap-3">
              {isNew ? (
                <Field label="Stock de départ (unités)">
                  <NumberInput value={s.initialStock} onChange={(v) => set({ initialStock: v })} placeholder="0" />
                </Field>
              ) : null}
              <Field label="Alerte stock bas (unités)" hint="Vide : pas d'alerte">
                <NumberInput value={s.lowStockUnits} onChange={(v) => set({ lowStockUnits: v })} placeholder="0" />
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm">
                Produit actif
                <span className="block text-[12px] text-muted">Un produit désactivé n&apos;est plus proposé dans les commandes.</span>
              </span>
              <Switch checked={s.active} onCheckedChange={(v) => set({ active: v })} />
            </label>
            <CustomFields entity="product" value={s.custom} onChange={(custom) => set({ custom })} />
          </Section>
        </form>
      )}
    </Drawer>
  );
}

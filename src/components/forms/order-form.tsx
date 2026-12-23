"use client";

import * as React from "react";
import { Plus, Repeat, TriangleAlert, X } from "lucide-react";
import { Button, Field, NumberInput, Segmented, Textarea, cn, toNumber, Input } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { report, toast } from "@/components/ui/toast";
import { spec, useApp } from "@/components/app/provider";
import { getLastOrderLines, getOrderDetail, saveOrder } from "@/server/actions";
import { addDays, money, qty, round2, todayISO } from "@/lib/format";
import type { OrderStatus } from "@/db/schema";
import type { Custom } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { CustomFields, FormFooter, Section } from "./form-parts";

type Line = {
  key: number;
  productId: number | null;
  productName: string;
  unitsPerCarton: number;
  cartons: string;
  units: string;
  unitPrice: string;
  discountPct: string;
};

let lineSeq = 1;
const emptyLine = (): Line => ({ key: lineSeq++, productId: null, productName: "", unitsPerCarton: 1, cartons: "", units: "", unitPrice: "", discountPct: "" });

function splitUnits(total: number, per: number) {
  if (per <= 1) return { cartons: "", units: total ? String(total) : "" };
  const c = Math.floor(total / per);
  const u = total % per;
  return { cartons: c ? String(c) : "", units: u ? String(u) : "" };
}

export function OrderForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, replaceTop } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [loading, setLoading] = React.useState(!isNew || !!sp.params.copy || !!sp.params.repeat);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [clientId, setClientId] = React.useState<string | null>(sp.params.client ?? null);
  const [date, setDate] = React.useState<string | null>(todayISO());
  const [dueDate, setDueDate] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<OrderStatus>("a_livrer");
  const [deliveryNumber, setDeliveryNumber] = React.useState("");
  const [discountPct, setDiscountPct] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [custom, setCustom] = React.useState<Custom>({});
  const [lines, setLines] = React.useState<Line[]>([emptyLine()]);
  const [number, setNumber] = React.useState<string | null>(null);

  const client = lookups.clients.find((c) => String(c.id) === clientId);
  const termsOf = React.useCallback(
    (cid: string | null) => {
      const c = lookups.clients.find((x) => String(x.id) === cid);
      return c?.paymentTermsDays ?? lookups.settings.defaultTermsDays;
    },
    [lookups],
  );

  const priceFor = React.useCallback(
    (cid: string | null, productId: number) => {
      const cp = lookups.clientPrices.find((p) => String(p.clientId) === cid && p.productId === productId);
      const p = lookups.products.find((x) => x.id === productId);
      return cp?.unitPrice ?? p?.unitPrice ?? 0;
    },
    [lookups],
  );

  const fillFromItems = React.useCallback(
    (items: { productId: number | null; productName: string; unitsPerCarton: number; units: number; unitPrice: number; discountPct: number }[], cid: string | null, refreshPrices: boolean) => {
      setLines(
        items.map((it) => ({
          key: lineSeq++,
          productId: it.productId,
          productName: it.productName,
          unitsPerCarton: it.unitsPerCarton,
          ...splitUnits(it.units, it.unitsPerCarton),
          unitPrice: String(refreshPrices && it.productId ? priceFor(cid, it.productId) : it.unitPrice),
          discountPct: it.discountPct ? String(it.discountPct) : "",
        })),
      );
    },
    [priceFor],
  );

  // Load existing order / copy / repeat
  React.useEffect(() => {
    let alive = true;
    (async () => {
      if (!isNew) {
        const d = await getOrderDetail(Number(sp.id));
        if (!alive || !d) return setLoading(false);
        const o = d.order;
        setNumber(o.number);
        setClientId(String(o.clientId));
        setDate(o.date);
        setDueDate(o.dueDate);
        setStatus(o.status);
        setDeliveryNumber(o.deliveryNumber ?? "");
        setDiscountPct(o.discountPct ? String(o.discountPct) : "");
        setNotes(o.notes ?? "");
        setCustom(o.custom ?? {});
        fillFromItems(d.items, String(o.clientId), false);
      } else if (sp.params.copy) {
        const d = await getOrderDetail(Number(sp.params.copy));
        if (alive && d) {
          setClientId(String(d.order.clientId));
          setDiscountPct(d.order.discountPct ? String(d.order.discountPct) : "");
          setDueDate(addDays(todayISO(), termsOf(String(d.order.clientId))));
          fillFromItems(d.items, String(d.order.clientId), true);
        }
      } else if (sp.params.repeat && sp.params.client) {
        const last = await getLastOrderLines(Number(sp.params.client));
        if (alive && last) {
          setDiscountPct(last.discountPct ? String(last.discountPct) : "");
          fillFromItems(last.items, sp.params.client, true);
          toast(`Lignes reprises de la commande ${last.number}`);
        }
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Default due date for new orders
  React.useEffect(() => {
    if (isNew && clientId && date && !sp.params.copy) setDueDate(addDays(date, termsOf(clientId)));
  }, [clientId, date, isNew, termsOf, sp.params.copy]);

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const pickProduct = (key: number, pid: string | null) => {
    const p = lookups.products.find((x) => String(x.id) === pid);
    if (!p) return setLine(key, { productId: null });
    setLine(key, {
      productId: p.id,
      productName: p.name,
      unitsPerCarton: p.unitsPerCarton,
      unitPrice: String(priceFor(clientId, p.id)),
      discountPct: client?.discountPct ? String(client.discountPct) : "",
    });
    // add a fresh line automatically when the last one gets a product
    setLines((ls) => (ls.at(-1)?.key === key ? [...ls, emptyLine()] : ls));
  };

  const computed = lines.map((l) => {
    const units = toNumber(l.cartons) * l.unitsPerCarton + toNumber(l.units);
    const total = round2(units * toNumber(l.unitPrice) * (1 - toNumber(l.discountPct) / 100));
    return { ...l, totalUnits: units, total };
  });
  const subtotal = round2(computed.reduce((n, l) => n + l.total, 0));
  const total = round2(subtotal * (1 - toNumber(discountPct) / 100));
  const filled = computed.filter((l) => l.productName && l.totalUnits > 0);

  const projected = client ? client.balance + total : 0;
  const overLimit = !!client?.creditLimit && isNew && projected > client.creditLimit;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId) return setError("Choisissez un client.");
    if (!filled.length) return setError("Ajoutez au moins un produit avec une quantité.");
    setSaving(true);
    const res = await saveOrder({
      id: isNew ? undefined : Number(sp.id),
      clientId: Number(clientId),
      date: date ?? todayISO(),
      dueDate,
      status,
      deliveryNumber: deliveryNumber || null,
      discountPct: toNumber(discountPct),
      notes,
      custom,
      items: filled.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        unitsPerCarton: l.unitsPerCarton,
        units: l.totalUnits,
        unitPrice: toNumber(l.unitPrice),
        discountPct: toNumber(l.discountPct),
      })),
    });
    setSaving(false);
    if (report(res) && res.ok) {
      mutated();
      replaceTop(spec("order", res.data!.id));
    }
  };

  const repeatLast = async () => {
    if (!clientId) return;
    const last = await getLastOrderLines(Number(clientId));
    if (!last) return toast("Ce client n'a pas encore de commande.", { tone: "error" });
    setDiscountPct(last.discountPct ? String(last.discountPct) : "");
    fillFromItems(last.items, clientId, true);
    toast(`Lignes reprises de la commande ${last.number}`);
  };

  const productOptions = React.useMemo(
    () =>
      lookups.products.map((p) => ({
        value: String(p.id),
        label: p.name,
        sub: [p.ref, p.unitLabel, p.unitsPerCarton > 1 ? `${p.unitsPerCarton} u/ct` : null].filter(Boolean).join(", "),
        right: <span className={cn("tnum", p.stock <= 0 ? "text-debt" : "text-muted")}>{qty(p.stock, p.unitsPerCarton)}</span>,
      })),
    [lookups.products],
  );

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      width="lg"
      title={isNew ? "Nouvelle commande" : `Modifier ${number ?? "la commande"}`}
      footer={<FormFooter formId={formId} onCancel={onClose} saving={saving} submitLabel={isNew ? "Créer la commande" : "Enregistrer"} />}
    >
      {loading ? (
        <Loading />
      ) : (
        <form id={formId} onSubmit={submit} className="flex flex-col">
          <Section>
            <Field label="Client">
              <Combobox
                autoOpen={isNew && !clientId}
                value={clientId}
                onChange={setClientId}
                placeholder="Choisir un client"
                searchPlaceholder="Nom, ville…"
                options={lookups.clients.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                  sub: c.city ?? undefined,
                  right: c.balance > 0.005 ? <span className="tnum text-debt">{money(c.balance)}</span> : null,
                }))}
              />
            </Field>
            {client && client.balance > 0.005 ? (
              <p className={cn("-mt-2 flex items-center gap-1.5 text-[13px]", overLimit ? "text-debt" : "text-muted")}>
                {overLimit ? <TriangleAlert className="size-4" /> : null}
                Doit déjà {money(client.balance)}
                {client.creditLimit ? `, plafond ${money(client.creditLimit)}` : ""}
                {overLimit ? ". Cette commande dépasse le plafond." : "."}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <DatePicker value={date} onChange={setDate} />
              </Field>
              <Field label="Échéance de paiement">
                <DatePicker
                  value={dueDate}
                  onChange={setDueDate}
                  clearable
                  placeholder="Aucune"
                  quick={[
                    { label: "Comptant", value: date ?? todayISO() },
                    { label: "+15 j", value: addDays(date ?? todayISO(), 15) },
                    { label: "+30 j", value: addDays(date ?? todayISO(), 30) },
                    { label: "+60 j", value: addDays(date ?? todayISO(), 60) },
                  ]}
                />
              </Field>
            </div>
          </Section>

          <Section>
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-ink-2">Produits</h3>
              {isNew && clientId ? (
                <Button size="sm" variant="ghost" onClick={repeatLast}>
                  <Repeat /> Reprendre la dernière commande
                </Button>
              ) : null}
            </div>
            <div className="hidden grid-cols-[minmax(0,1fr)_72px_72px_104px_64px_32px] gap-2 text-[12px] font-medium text-muted md:grid">
              <span>Produit</span>
              <span className="text-right">Cartons</span>
              <span className="text-right">Unités</span>
              <span className="text-right">Prix unitaire</span>
              <span className="text-right">Remise</span>
              <span />
            </div>
            <div className="flex flex-col gap-3 md:gap-2">
              {computed.map((l, idx) => {
                const prod = lookups.products.find((p) => p.id === l.productId);
                const short = prod && l.totalUnits > prod.stock;
                return (
                  <div key={l.key} className="rounded-md border border-rule p-3 md:rounded-none md:border-0 md:p-0">
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_72px_72px_104px_64px_32px] md:items-center">
                      <div className="col-span-2 flex gap-2 md:col-span-1">
                        <div className="min-w-0 flex-1">
                          {l.productId || !l.productName ? (
                            <Combobox
                              value={l.productId ? String(l.productId) : null}
                              onChange={(v) => pickProduct(l.key, v)}
                              options={productOptions}
                              placeholder={`Produit ${idx + 1}`}
                              searchPlaceholder="Nom ou référence…"
                              footer={(close, q) =>
                                q ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLine(l.key, { productId: null, productName: q, unitPrice: "" });
                                      close();
                                    }}
                                    className="w-full rounded-[6px] px-2.5 py-2 text-left text-sm text-accent hover:bg-accent-soft"
                                  >
                                    Utiliser « {q} » (hors catalogue)
                                  </button>
                                ) : null
                              }
                            />
                          ) : (
                            <Input value={l.productName} onChange={(e) => setLine(l.key, { productName: e.target.value })} aria-label="Produit hors catalogue" />
                          )}
                        </div>
                        <button type="button" aria-label="Retirer la ligne" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [emptyLine()]))} className="flex size-10 shrink-0 items-center justify-center rounded-sm text-faint hover:bg-surface hover:text-debt md:hidden">
                          <X className="size-4" />
                        </button>
                      </div>
                      <label className="flex flex-col gap-1 md:block">
                        <span className="text-[12px] text-muted md:hidden">Cartons{l.unitsPerCarton > 1 ? ` (${l.unitsPerCarton} u)` : ""}</span>
                        <NumberInput value={l.cartons} onChange={(v) => setLine(l.key, { cartons: v })} disabled={l.unitsPerCarton <= 1} placeholder={l.unitsPerCarton <= 1 ? "—" : "0"} aria-label="Cartons" />
                      </label>
                      <label className="flex flex-col gap-1 md:block">
                        <span className="text-[12px] text-muted md:hidden">Unités</span>
                        <NumberInput value={l.units} onChange={(v) => setLine(l.key, { units: v })} placeholder="0" aria-label="Unités" />
                      </label>
                      <label className="flex flex-col gap-1 md:block">
                        <span className="text-[12px] text-muted md:hidden">Prix unitaire</span>
                        <NumberInput value={l.unitPrice} onChange={(v) => setLine(l.key, { unitPrice: v })} placeholder="0" aria-label="Prix unitaire" />
                      </label>
                      <label className="flex flex-col gap-1 md:block">
                        <span className="text-[12px] text-muted md:hidden">Remise %</span>
                        <NumberInput value={l.discountPct} onChange={(v) => setLine(l.key, { discountPct: v })} placeholder="0" suffix="%" aria-label="Remise en %" />
                      </label>
                      <button type="button" aria-label="Retirer la ligne" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [emptyLine()]))} className="hidden size-8 items-center justify-center rounded-sm text-faint hover:bg-surface hover:text-debt md:flex">
                        <X className="size-4" />
                      </button>
                    </div>
                    {l.productName && (l.totalUnits > 0 || short) ? (
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] md:pr-10">
                        <span className={cn(short ? "text-due" : "text-muted")}>
                          {l.totalUnits > 0 ? qty(l.totalUnits, l.unitsPerCarton) : ""}
                          {short ? `, stock disponible : ${qty(prod!.stock, prod!.unitsPerCarton)}` : ""}
                        </span>
                        <span className="tnum font-medium text-ink">{money(l.total)}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <Button className="self-start" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
              <Plus /> Ajouter une ligne
            </Button>

            <div className="ml-auto flex w-full max-w-[320px] flex-col gap-1.5 pt-2">
              <div className="flex items-center justify-between text-sm text-muted">
                <span>Sous-total</span>
                <span className="tnum">{money(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-muted">
                <span>Remise globale</span>
                <NumberInput value={discountPct} onChange={setDiscountPct} suffix="%" placeholder="0" className="w-[96px]" inputClassName="h-8 md:h-8" />
              </div>
              <div className="flex items-center justify-between border-t border-rule pt-2 text-[17px] font-bold">
                <span>Total</span>
                <span className="tnum">{money(total)}</span>
              </div>
            </div>
          </Section>

          <Section title="Livraison">
            <Segmented
              value={status}
              onChange={setStatus}
              options={[
                { value: "a_livrer", label: "À livrer" },
                { value: "partielle", label: "En partie" },
                { value: "livree", label: "Livrée" },
                ...(isNew ? [] : [{ value: "annulee" as OrderStatus, label: "Annulée" }]),
              ]}
            />
            {status === "livree" || status === "partielle" ? (
              <Field label="N° de bon de livraison" hint="Laissez vide pour le numéroter automatiquement.">
                <Input value={deliveryNumber} onChange={(e) => setDeliveryNumber(e.target.value)} placeholder="Automatique" />
              </Field>
            ) : null}
          </Section>

          <Section title="Notes et champs">
            <Field label="Note">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. Livrer avant 10 h, quai arrière" />
            </Field>
            <CustomFields entity="order" value={custom} onChange={setCustom} />
          </Section>
          {error ? <p className="px-5 pb-4 text-sm text-debt">{error}</p> : null}
        </form>
      )}
    </Drawer>
  );
}

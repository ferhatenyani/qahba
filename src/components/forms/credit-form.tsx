"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { Button, Field, NumberInput, Segmented, Switch, Textarea, toNumber } from "@/components/ui/core";
import { Drawer, Select } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { useApp } from "@/components/app/provider";
import { getOrderDetail, getRecord, saveCredit } from "@/server/actions";
import { date as fmtDate, money, round2, todayISO } from "@/lib/format";
import type { CreditRow } from "@/lib/types";
import type { DrawerProps } from "@/components/drawers/host";
import { Loading } from "@/components/drawers/parts";
import { FormFooter, Section } from "./form-parts";

const NONE = "none";
const REASONS = ["Produit endommagé", "Date dépassée", "Erreur de livraison", "Invendu repris", "Geste commercial"];
type Line = { key: number; productId: number | null; productName: string; units: string; unitPrice: string };
let seq = 1;

export function CreditForm({ spec: sp, open, onClose }: DrawerProps) {
  const { lookups, mutated, close } = useApp();
  const isNew = sp.id === "new";
  const formId = React.useId();
  const [loading, setLoading] = React.useState(!isNew);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [clientId, setClientId] = React.useState<string | null>(sp.params.client ?? null);
  const [orderId, setOrderId] = React.useState<string>(sp.params.order ?? NONE);
  const [date, setDate] = React.useState<string | null>(todayISO());
  const [reason, setReason] = React.useState("");
  const [mode, setMode] = React.useState<"lines" | "amount">("lines");
  const [lines, setLines] = React.useState<Line[]>([{ key: seq++, productId: null, productName: "", units: "", unitPrice: "" }]);
  const [amount, setAmount] = React.useState("");
  const [restock, setRestock] = React.useState(false);
  const [number, setNumber] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isNew) return;
    getRecord("credit", Number(sp.id)).then((r) => {
      const c = r as CreditRow | null;
      if (c) {
        setNumber(c.number);
        setClientId(String(c.clientId));
        setOrderId(c.orderId ? String(c.orderId) : NONE);
        setDate(c.date);
        setReason(c.reason ?? "");
        setRestock(c.restock);
        if (c.lines.length) {
          setMode("lines");
          setLines(c.lines.map((l) => ({ key: seq++, productId: l.productId, productName: l.productName, units: String(l.units), unitPrice: String(l.unitPrice) })));
        } else {
          setMode("amount");
          setAmount(String(c.amount));
        }
      }
      setLoading(false);
    });
  }, [isNew, sp.id]);

  // Prices from the linked order, when there is one.
  const [orderPrices, setOrderPrices] = React.useState<Map<number, number>>(new Map());
  React.useEffect(() => {
    if (orderId === NONE) return setOrderPrices(new Map());
    getOrderDetail(Number(orderId)).then((d) => {
      if (d) setOrderPrices(new Map(d.items.filter((i) => i.productId).map((i) => [i.productId!, i.unitPrice * (1 - i.discountPct / 100)])));
    });
  }, [orderId]);

  const priceFor = (pid: number) => {
    if (orderPrices.has(pid)) return orderPrices.get(pid)!;
    const cp = lookups.clientPrices.find((p) => String(p.clientId) === clientId && p.productId === pid);
    return cp?.unitPrice ?? lookups.products.find((p) => p.id === pid)?.unitPrice ?? 0;
  };

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const total = mode === "lines" ? round2(lines.reduce((n, l) => n + toNumber(l.units) * toNumber(l.unitPrice), 0)) : toNumber(amount);
  const clientOrders = lookups.orders.filter((o) => String(o.clientId) === clientId && o.status !== "annulee");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return setError("Choisissez un client.");
    if (total <= 0) return setError(mode === "lines" ? "Ajoutez les produits retournés." : "Indiquez un montant.");
    setSaving(true);
    const res = await saveCredit({
      id: isNew ? undefined : Number(sp.id),
      clientId: Number(clientId),
      orderId: orderId === NONE ? null : Number(orderId),
      date: date ?? todayISO(),
      reason,
      restock: mode === "lines" && restock,
      lines:
        mode === "lines"
          ? lines
              .filter((l) => l.productName && toNumber(l.units) > 0)
              .map((l) => ({ productId: l.productId, productName: l.productName, units: Math.round(toNumber(l.units)), unitPrice: toNumber(l.unitPrice) }))
          : [],
      amount: mode === "amount" ? toNumber(amount) : null,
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
      title={isNew ? "Nouvel avoir" : `Avoir ${number ?? ""}`}
      description="Retour de marchandise ou geste commercial : réduit ce que le client doit."
      footer={
        <FormFooter formId={formId} onCancel={onClose} saving={saving} submitLabel={isNew ? `Créer l'avoir (${money(total)})` : "Enregistrer"} deleteEntity={isNew ? undefined : "credit"} deleteId={isNew ? undefined : Number(sp.id)} onDeleted={close} />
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
                  setOrderId(NONE);
                }}
                options={lookups.clients.map((c) => ({ value: String(c.id), label: c.name, sub: c.city ?? undefined }))}
                placeholder="Choisir un client"
              />
            </Field>
            {clientId ? (
              <Field label="Commande concernée">
                <Select value={orderId} onChange={setOrderId} options={[{ value: NONE, label: "Aucune en particulier" }, ...clientOrders.map((o) => ({ value: String(o.id), label: `${o.number}, ${fmtDate(o.date)}` }))]} />
              </Field>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <DatePicker value={date} onChange={setDate} />
              </Field>
              <Field label="Motif">
                <Combobox
                  value={reason || null}
                  onChange={(v) => setReason(v ?? "")}
                  clearable
                  options={[...new Set([...REASONS, ...(reason ? [reason] : [])])].map((r) => ({ value: r, label: r }))}
                  placeholder="Choisir"
                  footer={(closeIt, q) =>
                    q ? (
                      <button type="button" onClick={() => { setReason(q); closeIt(); }} className="w-full rounded-[6px] px-2.5 py-2 text-left text-sm text-accent hover:bg-accent-soft">
                        Utiliser « {q} »
                      </button>
                    ) : null
                  }
                />
              </Field>
            </div>
          </Section>
          <Section>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "lines", label: "Produits retournés" },
                { value: "amount", label: "Montant libre" },
              ]}
            />
            {mode === "lines" ? (
              <>
                <div className="flex flex-col gap-2">
                  {lines.map((l) => (
                    <div key={l.key} className="grid grid-cols-[minmax(0,1fr)_76px_100px_32px] items-center gap-2">
                      <Combobox
                        value={l.productId ? String(l.productId) : null}
                        onChange={(v) => {
                          const p = lookups.products.find((x) => String(x.id) === v);
                          if (p) setLine(l.key, { productId: p.id, productName: p.name, unitPrice: String(round2(priceFor(p.id))) });
                        }}
                        options={lookups.products.map((p) => ({ value: String(p.id), label: p.name, sub: p.ref ?? undefined }))}
                        placeholder="Produit"
                      />
                      <NumberInput value={l.units} onChange={(v) => setLine(l.key, { units: v })} placeholder="Unités" aria-label="Unités retournées" />
                      <NumberInput value={l.unitPrice} onChange={(v) => setLine(l.key, { unitPrice: v })} placeholder="Prix" aria-label="Prix unitaire" />
                      <button type="button" aria-label="Retirer" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))} className="flex size-8 items-center justify-center rounded-sm text-faint hover:bg-surface hover:text-debt">
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <Button className="self-start" onClick={() => setLines((ls) => [...ls, { key: seq++, productId: null, productName: "", units: "", unitPrice: "" }])}>
                  <Plus /> Ajouter un produit
                </Button>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-sm">
                    Remettre en stock
                    <span className="block text-[12px] text-muted">Seulement si la marchandise est revendable.</span>
                  </span>
                  <Switch checked={restock} onCheckedChange={setRestock} />
                </label>
              </>
            ) : (
              <Field label="Montant de l'avoir">
                <NumberInput value={amount} onChange={setAmount} suffix="DA" />
              </Field>
            )}
            <div className="flex items-center justify-between border-t border-rule pt-3 text-[17px] font-bold">
              <span>Montant de l&apos;avoir</span>
              <span className="tnum">{money(total)}</span>
            </div>
            {error ? <p className="text-sm text-debt">{error}</p> : null}
          </Section>
        </form>
      )}
    </Drawer>
  );
}

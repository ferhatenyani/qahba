"use client";

import * as React from "react";
import { ArrowDownToLine, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge, Button, Empty, Field, Input, NumberInput, Segmented, cn, toNumber } from "@/components/ui/core";
import { Dialog, Drawer, Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { report, toast } from "@/components/ui/toast";
import { spec, useApp, useDetail } from "@/components/app/provider";
import { addStockMovement, deleteStockMovement, getProductDetail, restore, setClientPrice, softDelete } from "@/server/actions";
import { date as fmtDate, money, qty, todayISO } from "@/lib/format";
import type { DrawerProps } from "./host";
import { ListRow, Loading, NotFound, Tabs } from "./parts";

export function ProductDrawer({ spec: sp, open, onClose }: DrawerProps) {
  const id = Number(sp.id);
  const { open: openDrawer, mutated, close, lookups } = useApp();
  const { data, loading } = useDetail(() => getProductDetail(id), [id]);
  const p = data?.product;
  const [moving, setMoving] = React.useState(false);
  const [addPrice, setAddPrice] = React.useState(false);

  const del = async () => {
    const res = await softDelete("product", [id]);
    if (res.ok) {
      close();
      mutated();
      toast("Produit supprimé", { action: { label: "Annuler", onClick: async () => { report(await restore("product", [id])); mutated(); } } });
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      width="md"
      title={p?.name ?? (loading ? "…" : "Produit")}
      description={p ? [p.ref, p.category, p.unitLabel].filter(Boolean).join(", ") || "Produit" : null}
      header={
        p ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => openDrawer(spec("product-form", id))}>
              <Pencil />
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Plus d'actions">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem icon={<Trash2 />} danger onSelect={del}>
                  Supprimer le produit
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        ) : null
      }
    >
      {loading && !data ? (
        <Loading />
      ) : !p || !data ? (
        <NotFound />
      ) : (
        <>
          <div className="px-4 pb-4 pt-5 md:px-5">
            <p className="text-[13px] font-medium text-muted">En stock</p>
            <p className={cn("tnum mt-0.5 text-[34px] font-bold leading-none tracking-[-0.02em]", p.stock < 0 ? "text-debt" : p.low ? "text-due" : "text-ink")}>
              {qty(p.stock, p.unitsPerCarton)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.unitsPerCarton > 1 ? <Badge>{p.stock} unités</Badge> : null}
              {p.low ? <Badge tone="due">Stock bas (seuil {p.lowStockUnits} u)</Badge> : null}
              {p.stock < 0 ? <Badge tone="debt">Stock négatif : enregistrez une entrée</Badge> : null}
              {!p.active ? <Badge>Désactivé</Badge> : null}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Prix unitaire" value={money(p.unitPrice)} />
              <Stat label={`Carton (${p.unitsPerCarton} u)`} value={money(p.cartonPrice)} />
              <Stat label="Vendu sur 30 j" value={qty(p.soldUnits30, p.unitsPerCarton)} />
              <Stat label="CA sur 30 j" value={money(p.sales30)} />
            </dl>
            <div className="mt-4 flex gap-2">
              <Button variant="primary" onClick={() => setMoving(true)}>
                <ArrowDownToLine /> Mouvement de stock
              </Button>
            </div>
          </div>
          <Tabs
            tabs={[
              {
                value: "moves",
                label: "Mouvements",
                count: data.movements.length,
                content:
                  data.movements.length === 0 ? (
                    <Empty title="Aucun mouvement" text="Enregistrez vos réceptions de marchandise pour suivre le stock." />
                  ) : (
                    <div className="divide-y divide-rule py-1">
                      {data.movements.map((m) => (
                        <div key={m.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{m.units > 0 ? "Entrée" : "Sortie"}{m.note ? ` : ${m.note}` : ""}</p>
                            <p className="text-[13px] text-muted">{fmtDate(m.date)}</p>
                          </div>
                          <span className={cn("tnum text-sm font-semibold", m.units > 0 ? "text-paid" : "text-debt")}>
                            {m.units > 0 ? "+" : "−"}
                            {qty(Math.abs(m.units), p.unitsPerCarton)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Supprimer le mouvement"
                            onClick={async () => {
                              if (report(await deleteStockMovement(m.id))) mutated();
                            }}
                          >
                            <X />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ),
              },
              {
                value: "sales",
                label: "Ventes",
                count: data.sales.length,
                content:
                  data.sales.length === 0 ? (
                    <Empty title="Aucune vente" text="Les commandes contenant ce produit apparaîtront ici." />
                  ) : (
                    <div className="divide-y divide-rule py-1">
                      {data.sales.map((s, i) => (
                        <ListRow
                          key={i}
                          onClick={() => openDrawer(spec("order", s.orderId))}
                          title={s.clientName}
                          sub={
                            <>
                              <span>{s.number}</span>
                              <span>{fmtDate(s.date)}</span>
                              {s.cancelled ? <Badge>Annulée</Badge> : null}
                            </>
                          }
                          right={<span className="tnum">{qty(s.units, p.unitsPerCarton)}</span>}
                          rightSub={<span className="tnum text-muted">{money(s.lineTotal)}</span>}
                        />
                      ))}
                    </div>
                  ),
              },
              {
                value: "prices",
                label: "Prix spéciaux",
                count: data.prices.length,
                content: (
                  <div className="py-1">
                    {data.prices.length === 0 ? <p className="px-4 pt-3 text-[13px] text-muted md:px-5">Aucun client n&apos;a de prix négocié pour ce produit.</p> : null}
                    <div className="divide-y divide-rule">
                      {data.prices.map((cp) => (
                        <div key={cp.clientId} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                          <button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-accent" onClick={() => openDrawer(spec("client", cp.clientId))}>
                            {cp.clientName}
                          </button>
                          <span className="tnum text-sm font-semibold">{money(cp.unitPrice)}</span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Retirer"
                            onClick={async () => {
                              if (report(await setClientPrice(cp.clientId, id, null))) mutated();
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="px-4 pt-2 md:px-5">
                      <Button onClick={() => setAddPrice(true)}>
                        <Plus /> Ajouter un prix client
                      </Button>
                    </div>
                  </div>
                ),
              },
            ]}
          />
          <StockDialog open={moving} onOpenChange={setMoving} productId={id} perCarton={p.unitsPerCarton} />
          <ClientPriceDialog open={addPrice} onOpenChange={setAddPrice} productId={id} basePrice={p.unitPrice} clients={lookups.clients} />
        </>
      )}
    </Drawer>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="tnum text-sm font-semibold">{value}</dd>
    </div>
  );
}

function StockDialog({ open, onOpenChange, productId, perCarton }: { open: boolean; onOpenChange: (v: boolean) => void; productId: number; perCarton: number }) {
  const { mutated } = useApp();
  const [dir, setDir] = React.useState<"in" | "out">("in");
  const [cartons, setCartons] = React.useState("");
  const [units, setUnits] = React.useState("");
  const [date, setDate] = React.useState<string | null>(todayISO());
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const total = toNumber(cartons) * perCarton + toNumber(units);
  const save = async () => {
    setBusy(true);
    const res = await addStockMovement({ productId, date: date ?? todayISO(), units: dir === "in" ? total : -total, note: note || (dir === "in" ? "Réception" : "Ajustement") });
    setBusy(false);
    if (report(res)) {
      mutated();
      onOpenChange(false);
      setCartons("");
      setUnits("");
      setNote("");
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Mouvement de stock"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button variant="primary" loading={busy} disabled={!total} onClick={save}>
            {dir === "in" ? "Enregistrer l'entrée" : "Enregistrer la sortie"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: "in", label: "Entrée (réception)" },
            { value: "out", label: "Sortie (perte, casse)" },
          ]}
        />
        <div className={cn("grid gap-3", perCarton > 1 ? "grid-cols-2" : "grid-cols-1")}>
          {perCarton > 1 ? (
            <Field label={`Cartons (${perCarton} u)`}>
              <NumberInput autoFocus value={cartons} onChange={setCartons} />
            </Field>
          ) : null}
          <Field label="Unités">
            <NumberInput value={units} onChange={setUnits} />
          </Field>
        </div>
        <p className="tnum text-[13px] text-muted">Total : {total} unités</p>
        <Field label="Date">
          <DatePicker value={date} onChange={setDate} />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={dir === "in" ? "Ex. Livraison usine" : "Ex. Cartons abîmés"} />
        </Field>
      </div>
    </Dialog>
  );
}

function ClientPriceDialog({
  open,
  onOpenChange,
  productId,
  basePrice,
  clients,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  productId: number;
  basePrice: number;
  clients: { id: number; name: string; city: string | null }[];
}) {
  const { mutated } = useApp();
  const [clientId, setClientId] = React.useState<string | null>(null);
  const [price, setPrice] = React.useState(String(basePrice));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Prix client"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button
            variant="primary"
            disabled={!clientId}
            onClick={async () => {
              if (report(await setClientPrice(Number(clientId), productId, toNumber(price)))) {
                mutated();
                onOpenChange(false);
                setClientId(null);
              }
            }}
          >
            Enregistrer le prix
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Client">
          <Combobox value={clientId} onChange={setClientId} options={clients.map((c) => ({ value: String(c.id), label: c.name, sub: c.city ?? undefined }))} placeholder="Choisir un client" />
        </Field>
        <Field label="Prix unitaire" hint={`Prix catalogue : ${money(basePrice)}`}>
          <NumberInput value={price} onChange={setPrice} suffix="DA" />
        </Field>
      </div>
    </Dialog>
  );
}

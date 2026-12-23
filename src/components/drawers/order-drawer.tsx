"use client";

import * as React from "react";
import { Banknote, Ban, Copy, FileText, MoreHorizontal, Pencil, Trash2, Truck, Undo2, RotateCcw } from "lucide-react";
import { Badge, Button, cn } from "@/components/ui/core";
import { Drawer, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { report, toast } from "@/components/ui/toast";
import { spec, useApp, useDetail } from "@/components/app/provider";
import { getOrderDetail, restore, setOrderStatus, softDelete } from "@/server/actions";
import { date as fmtDate, dateTime, money, qty, round2 } from "@/lib/format";
import { labelOf, ORDER_STATUS, PAY_STATE, PAYMENT_METHODS, PAYMENT_STATUS, toneOf } from "@/lib/labels";
import { orderPdf } from "@/lib/pdf-docs";
import { displayCustom } from "@/components/table/custom-cell";
import type { DrawerProps } from "./host";
import { KV, ListRow, Loading, NotFound, Photos, SectionTitle } from "./parts";

export function OrderDrawer({ spec: sp, open, onClose }: DrawerProps) {
  const id = Number(sp.id);
  const { open: openDrawer, lookups, mutated, close } = useApp();
  const { data, loading } = useDetail(() => getOrderDetail(id), [id]);
  const o = data?.order;

  const status = async (s: "livree" | "a_livrer" | "partielle" | "annulee") => {
    if (report(await setOrderStatus([id], s))) mutated();
  };
  const del = async () => {
    const res = await softDelete("order", [id]);
    if (res.ok) {
      close();
      mutated();
      toast(`Commande ${o?.number ?? ""} supprimée`, {
        action: { label: "Annuler", onClick: async () => { report(await restore("order", [id])); mutated(); } },
      });
    } else report(res);
  };
  const subtotal = data ? round2(data.items.reduce((n, it) => n + it.lineTotal, 0)) : 0;
  const fields = lookups.fields.filter((f) => f.entity === "order");

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      width="lg"
      title={o ? `Commande ${o.number}` : loading ? "…" : "Commande"}
      description={
        o ? (
          <button type="button" className="text-accent hover:underline" onClick={() => openDrawer(spec("client", o.clientId))}>
            {o.clientName}
          </button>
        ) : null
      }
      header={
        o ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => openDrawer(spec("order-form", id))}>
              <Pencil />
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Plus d'actions">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-[250px]">
                <MenuItem icon={<FileText />} onSelect={() => data && orderPdf(data, lookups.settings.company, "commande")}>
                  Bon de commande (PDF)
                </MenuItem>
                <MenuItem icon={<FileText />} onSelect={() => data && orderPdf(data, lookups.settings.company, "livraison")}>
                  Bon de livraison (PDF)
                </MenuItem>
                <MenuSeparator />
                {o.status !== "livree" ? (
                  <MenuItem icon={<Truck />} onSelect={() => status("livree")}>
                    Marquer comme livrée
                  </MenuItem>
                ) : (
                  <MenuItem icon={<RotateCcw />} onSelect={() => status("a_livrer")}>
                    Remettre à livrer
                  </MenuItem>
                )}
                <MenuItem icon={<Undo2 />} onSelect={() => openDrawer(spec("credit-form", "new", { client: o.clientId, order: id }))}>
                  Créer un avoir (retour)
                </MenuItem>
                <MenuItem icon={<Copy />} onSelect={() => openDrawer(spec("order-form", "new", { client: o.clientId, copy: id }))}>
                  Dupliquer
                </MenuItem>
                <MenuSeparator />
                {o.status !== "annulee" ? (
                  <MenuItem icon={<Ban />} danger onSelect={() => status("annulee")}>
                    Annuler la commande
                  </MenuItem>
                ) : (
                  <MenuItem icon={<RotateCcw />} onSelect={() => status("a_livrer")}>
                    Rétablir la commande
                  </MenuItem>
                )}
                <MenuItem icon={<Trash2 />} danger onSelect={del}>
                  Supprimer
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        ) : null
      }
    >
      {loading && !data ? (
        <Loading />
      ) : !o || !data ? (
        <NotFound />
      ) : (
        <>
          <div className="px-4 pb-4 pt-5 md:px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-muted">
                  {o.status === "annulee" ? "Commande annulée" : o.balance > 0.005 ? "Reste à payer" : "Payée"}
                </p>
                <p
                  className={cn(
                    "tnum mt-0.5 text-[34px] font-bold leading-none tracking-[-0.02em]",
                    o.status === "annulee" ? "text-muted line-through" : o.balance > 0.005 ? "text-debt" : "text-paid",
                  )}
                >
                  {money(o.status === "annulee" ? o.total : o.balance > 0.005 ? o.balance : o.total)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={toneOf(PAY_STATE, o.payState)}>
                    {labelOf(PAY_STATE, o.payState)}
                    {o.payState === "en_retard" ? ` de ${o.overdueDays} j` : ""}
                  </Badge>
                  <Badge tone={toneOf(ORDER_STATUS, o.status)}>{labelOf(ORDER_STATUS, o.status)}</Badge>
                  {data.payments.some((p) => p.status === "en_attente") ? <Badge tone="due">Chèque ou traite à encaisser</Badge> : null}
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-x-5 text-right">
                <div>
                  <dt className="text-[12px] text-muted">Total</dt>
                  <dd className="tnum text-sm font-medium">{money(o.total)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted">Payé</dt>
                  <dd className="tnum text-sm font-medium">{money(o.paid)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted">Avoirs</dt>
                  <dd className="tnum text-sm font-medium">{money(o.credited)}</dd>
                </div>
              </dl>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
              {o.balance > 0.005 && o.status !== "annulee" ? (
                <Button variant="primary" onClick={() => openDrawer(spec("payment-form", "new", { client: o.clientId, order: id, amount: o.balance }))}>
                  <Banknote /> Encaisser
                </Button>
              ) : null}
              {o.status === "a_livrer" || o.status === "partielle" ? (
                <Button onClick={() => status("livree")}>
                  <Truck /> Marquer livrée
                </Button>
              ) : null}
              <Button onClick={() => orderPdf(data, lookups.settings.company, "commande")}>
                <FileText /> Bon PDF
              </Button>
            </div>
          </div>

          {/* The order sheet */}
          <div className="mx-4 overflow-hidden rounded-md border border-rule md:mx-5">
            <div className="perforated h-2 bg-bg" aria-hidden />
            <div className="flex flex-wrap justify-between gap-2 px-4 pb-3 text-[13px] text-muted">
              <span>
                Du <span className="text-ink">{fmtDate(o.date)}</span>
                {o.dueDate ? (
                  <>
                    , échéance <span className={cn(o.payState === "en_retard" ? "font-medium text-debt" : "text-ink")}>{fmtDate(o.dueDate)}</span>
                  </>
                ) : null}
              </span>
              {o.deliveryNumber ? (
                <span>
                  BL <span className="text-ink">{o.deliveryNumber}</span>
                  {o.deliveredAt ? `, livré le ${fmtDate(o.deliveredAt)}` : ""}
                </span>
              ) : null}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-rule bg-surface text-[12px] text-muted">
                  <th className="px-4 py-2 text-left font-medium">Produit</th>
                  <th className="px-2 py-2 text-right font-medium">Qté</th>
                  <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">P.U.</th>
                  <th className="px-4 py-2 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.id} className="border-b border-rule last:border-0">
                    <td className="px-4 py-2.5">
                      {it.productId ? (
                        <button type="button" className="text-left hover:text-accent hover:underline" onClick={() => openDrawer(spec("product", it.productId!))}>
                          {it.productName}
                        </button>
                      ) : (
                        it.productName
                      )}
                      <span className="block text-[12px] text-muted sm:hidden">
                        {money(it.unitPrice)} / u{it.discountPct ? `, remise ${it.discountPct} %` : ""}
                      </span>
                      {it.discountPct ? <span className="hidden text-[12px] text-muted sm:block">Remise {it.discountPct} %</span> : null}
                    </td>
                    <td className="tnum whitespace-nowrap px-2 py-2.5 text-right">{qty(it.units, it.unitsPerCarton)}</td>
                    <td className="tnum hidden whitespace-nowrap px-2 py-2.5 text-right text-muted sm:table-cell">{money(it.unitPrice)}</td>
                    <td className="tnum whitespace-nowrap px-4 py-2.5 text-right font-medium">{money(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-rule-strong px-4 py-3">
              {o.discountPct ? (
                <>
                  <div className="flex justify-between text-sm text-muted">
                    <span>Sous-total</span>
                    <span className="tnum">{money(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-muted">
                    <span>Remise {o.discountPct} %</span>
                    <span className="tnum">- {money(subtotal - o.total)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between pt-0.5 text-[15px] font-semibold">
                <span>Total</span>
                <span className="tnum">{money(o.total)}</span>
              </div>
            </div>
          </div>

          {o.notes || fields.length ? (
            <div className="px-4 pt-3 md:px-5">
              <dl className="divide-y divide-rule">
                {fields.map((f) => (
                  <KV key={f.id} label={f.label}>
                    {displayCustom(f, o.custom?.[f.key]) || <span className="text-faint">—</span>}
                  </KV>
                ))}
              </dl>
              {o.notes ? <p className="mt-2 whitespace-pre-wrap rounded-sm bg-surface p-3 text-sm text-ink-2">{o.notes}</p> : null}
            </div>
          ) : null}

          <SectionTitle
            action={
              o.status !== "annulee" ? (
                <Button size="sm" variant="ghost" onClick={() => openDrawer(spec("payment-form", "new", { client: o.clientId, order: id, amount: o.balance > 0 ? o.balance : "" }))}>
                  Ajouter
                </Button>
              ) : null
            }
          >
            Versements sur cette commande
          </SectionTitle>
          {data.payments.length === 0 ? (
            <p className="px-4 pb-2 text-[13px] text-muted md:px-5">
              {o.paid > 0 ? "Payée grâce aux versements généraux du client (répartis sur les commandes les plus anciennes)." : "Aucun versement pour l'instant."}
            </p>
          ) : (
            <div className="divide-y divide-rule">
              {data.payments.map((p) => (
                <ListRow
                  key={p.id}
                  onClick={() => openDrawer(spec("payment-form", p.id))}
                  title={`${labelOf(PAYMENT_METHODS, p.method)}${p.reference ? ` n° ${p.reference}` : ""}`}
                  sub={
                    <>
                      <span>{fmtDate(p.date)}</span>
                      {p.method === "cheque" || p.method === "traite" ? <Badge tone={toneOf(PAYMENT_STATUS, p.status)}>{labelOf(PAYMENT_STATUS, p.status)}</Badge> : null}
                    </>
                  }
                  right={<span className={cn("tnum font-medium", p.status === "rejete" ? "text-muted line-through" : "text-paid")}>{money(p.amount)}</span>}
                />
              ))}
            </div>
          )}

          {data.credits.length ? (
            <>
              <SectionTitle>Avoirs</SectionTitle>
              <div className="divide-y divide-rule">
                {data.credits.map((c) => (
                  <ListRow key={c.id} onClick={() => openDrawer(spec("credit-form", c.id))} title={c.number} sub={[fmtDate(c.date), c.reason].filter(Boolean).join(", ")} right={<span className="tnum font-medium">{money(c.amount)}</span>} />
                ))}
              </div>
            </>
          ) : null}

          <SectionTitle>Photos</SectionTitle>
          <Photos entity="order" entityId={id} files={data.attachments} />

          {data.activity.length ? (
            <>
              <SectionTitle>Historique</SectionTitle>
              <ol className="px-4 pb-6 md:px-5">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex justify-between gap-3 py-1.5 text-[13px]">
                    <span className="text-ink-2">{a.summary}</span>
                    <span className="shrink-0 text-muted">{dateTime(a.createdAt)}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="h-6" />
          )}
        </>
      )}
    </Drawer>
  );
}

"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { spec, useData, useSheets } from "@/components/app/provider";
import { ClientLink, StatusBadge } from "@/components/app/parts";
import { Button, Empty, Progress, cn } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { confirmAction } from "@/components/ui/confirm";
import { report, toast } from "@/components/ui/toast";
import { deleteOrder, restoreOrder } from "@/server/actions";
import { ago, date as fmtDate, money, time } from "@/lib/format";
import { methodLabel } from "@/lib/labels";
import type { SheetProps } from "./host";

export function OrderSheet({ spec: sp, open, onClose }: SheetProps) {
  const { L } = useData();
  const { open: openSheet } = useSheets();
  const o = L.orderById.get(Number(sp.id));
  const [pending, start] = React.useTransition();

  if (!o) {
    return (
      <Drawer open={open} onOpenChange={(v) => !v && onClose()} title="Commande">
        <Empty title="Commande introuvable" text="Elle a peut-être été supprimée." />
      </Drawer>
    );
  }

  const pct = o.total > 0 ? (o.paid / o.total) * 100 : 0;
  const remove = async () => {
    const ok = await confirmAction({
      title: "Supprimer cette commande ?",
      text: o.allocations.length ? `La commande ${o.number} et ses ${o.allocations.length} paiement(s) seront supprimés.` : `La commande ${o.number} sera supprimée.`,
      confirmLabel: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const res = await deleteOrder(o.id);
      if (res.ok) {
        onClose();
        const token = res.data!.token;
        toast(res.message!, { action: { label: "Annuler", onClick: () => restoreOrder(o.id, token).then((r) => report(r)) } });
      } else report(res);
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={o.clientName}
      description={
        <span className="tnum">
          {o.number} · {fmtDate(o.date, "short")}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" size="icon" aria-label="Supprimer la commande" onClick={remove} loading={pending} className="text-debt hover:bg-debt-soft hover:text-debt">
            {pending ? null : <Trash2 />}
          </Button>
          <Button onClick={() => openSheet(spec("order-form", o.id))} className="flex-1 md:flex-none">
            <Pencil /> Modifier
          </Button>
          {o.balance > 0.005 ? (
            <Button variant="primary" onClick={() => openSheet(spec("payment-form", "new", { order: o.id }))} className="flex-[2] md:ml-auto md:flex-none">
              <Plus /> Ajouter un paiement
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5 p-4 md:p-5">
        {/* Amounts */}
        <div className="rounded-lg border border-rule p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted">{o.balance > 0.005 ? "Reste à payer" : "Commande"}</p>
              {o.balance > 0.005 ? (
                <p className={cn("tnum mt-0.5 text-[30px] font-semibold leading-tight tracking-[-0.02em]", o.old ? "text-debt" : "text-due")}>{money(o.balance)}</p>
              ) : (
                <p className="mt-1 flex items-center gap-2 text-[22px] font-semibold text-paid">
                  <CircleCheck className="size-6" /> Payée
                </p>
              )}
            </div>
            <StatusBadge status={o.status} />
          </div>
          <div className="mt-4">
            <Progress value={pct} tone={o.balance > 0.005 ? (o.old ? "debt" : "accent") : "paid"} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-[14px]">
            <div>
              <p className="text-[12px] text-muted">Total</p>
              <p className="tnum font-semibold text-ink">{money(o.total)}</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] text-muted">Déjà payé</p>
              <p className="tnum font-semibold text-paid">{money(o.paid)}</p>
            </div>
          </div>
        </div>

        {o.old ? (
          <p className="flex items-start gap-2.5 rounded-lg bg-debt-soft px-3.5 py-3 text-[14px] text-debt">
            <CircleAlert className="mt-0.5 size-[18px] shrink-0" />
            <span>
              Ancienne créance : commande passée {ago(o.date, L.today)} et pas encore payée en totalité.
            </span>
          </p>
        ) : null}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-[14px]">
          <dt className="text-muted">Client</dt>
          <dd className="min-w-0">
            <ClientLink id={o.clientId} name={o.clientName} />
          </dd>
          <dt className="text-muted">Date</dt>
          <dd className="tnum">{fmtDate(o.date, "day")} {o.date.slice(0, 4)}</dd>
          {o.notes ? (
            <>
              <dt className="text-muted">Détails</dt>
              <dd className="whitespace-pre-wrap break-words">{o.notes}</dd>
            </>
          ) : null}
        </dl>

        {/* Payment history */}
        <div>
          <h3 className="mb-2 text-[15px] font-semibold">Historique des paiements</h3>
          {o.allocations.length === 0 ? (
            <p className="rounded-lg border border-dashed border-rule-strong px-4 py-5 text-center text-[14px] text-muted">Aucun paiement pour l&apos;instant.</p>
          ) : (
            <ol className="relative flex flex-col">
              {o.allocations.map((a, i) => {
                const paidSoFar = o.allocations.slice(0, i + 1).reduce((n, x) => n + x.amount, 0);
                const partOfBigger = a.amount < a.payment.amount - 0.005;
                return (
                  <li key={`${a.paymentId}-${i}`}>
                    <button
                      type="button"
                      onClick={() => openSheet(spec("payment-form", a.paymentId))}
                      className="group flex w-full items-start gap-3 rounded-md px-1 py-2.5 text-left hover:bg-surface"
                    >
                      <span className="relative mt-1.5 flex flex-col items-center self-stretch">
                        <span className="size-2.5 rounded-full bg-paid" />
                        {i < o.allocations.length - 1 ? <span className="mt-1 w-px flex-1 bg-rule-strong" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="tnum text-[15px] font-semibold text-paid">+{money(a.amount)}</span>
                          <span className="tnum text-[12px] text-faint">payé {money(Math.round(paidSoFar * 100) / 100)}</span>
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {fmtDate(a.payment.date)} à {time(a.payment.createdAt)} · {methodLabel(a.payment.method)}
                          {a.payment.notes ? ` · ${a.payment.notes}` : ""}
                        </span>
                        {partOfBigger ? <span className="block text-[12px] text-faint">Partie d&apos;un versement de {money(a.payment.amount)}</span> : null}
                      </span>
                      <Pencil className="mt-1 size-4 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </Drawer>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Banknote, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { spec, useData, useSheets } from "@/components/app/provider";
import { Button, Card, Empty, SectionTitle, Stat, cn } from "@/components/ui/core";
import { capitalize, date as fmtDate, money, monthLabel, plural, time } from "@/lib/format";
import { methodLabel } from "@/lib/labels";
import { EPS } from "@/lib/ledger";
import { computeStats } from "@/lib/stats";
import { endOfMonth, startOfMonth } from "@/lib/dates";

export function HomeView() {
  const { L } = useData();
  const { open } = useSheets();
  const t = L.totals;

  const month = React.useMemo(() => computeStats(L, { from: startOfMonth(L.today), to: endOfMonth(L.today) }), [L]);
  const debtors = React.useMemo(
    () =>
      L.clients
        .filter((c) => c.currentDebt + c.oldDebt > EPS)
        .sort((a, b) => b.currentDebt + b.oldDebt - (a.currentDebt + a.oldDebt))
        .slice(0, 6),
    [L],
  );
  const recent = React.useMemo(() => {
    const items = [
      ...L.orders.map((o) => ({ kind: "order" as const, at: o.createdAt, id: o.id, o })),
      ...L.payments.map((p) => ({ kind: "payment" as const, at: p.createdAt, id: p.id, p })),
    ];
    return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);
  }, [L]);

  const empty = L.clients.length === 0;
  const today = capitalize(fmtDate(L.today, "day"));

  return (
    <Page>
      <PageHeader title="Accueil" description={today} />

      {empty ? (
        <Card className="rise mb-6 p-6">
          <p className="text-[18px] font-semibold">Bienvenue</p>
          <p className="mt-1 max-w-md text-[15px] text-muted">Commencez par enregistrer une commande. Vous pourrez créer le client au même moment.</p>
          <Button variant="primary" size="lg" className="mt-4" onClick={() => open(spec("order-form"))}>
            <Plus /> Nouvelle commande
          </Button>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* What is owed */}
        <Card className="p-5 md:p-6">
          <Stat label="Reste à encaisser" value={t.debt} tone={t.debt > EPS ? "debt" : "plain"} size="lg" sub={t.debtors ? `chez ${plural(t.debtors, "client")}` : "Personne ne vous doit d'argent."} />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <DebtLink href="/commandes?onglet=en-cours" label="En cours" hint="moins d'un mois" value={t.currentDebt} count={t.openOrders} tone="due" />
            <DebtLink href="/commandes?onglet=anciennes" label="Anciennes créances" hint="plus d'un mois" value={t.oldDebt} count={t.oldOrders} tone="debt" />
          </div>
          {t.credit > EPS ? <p className="mt-3 text-[13px] text-muted">Avances des clients (payé en trop) : <span className="tnum font-medium text-ink">{money(t.credit)}</span></p> : null}
        </Card>

        <div className="flex flex-col gap-4">
          {/* This month */}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[15px] font-semibold">{monthLabel(L.today)}</p>
              <Link href="/statistiques" transitionTypes={["nav"]} className="flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                Statistiques <ChevronRight className="size-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Commandé" value={month.ordered} sub={plural(month.orderCount, "commande")} />
              <Stat label="Encaissé" value={month.collected} tone="paid" sub={plural(month.paymentCount, "paiement")} />
            </div>
          </Card>

          {/* Quick actions */}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => open(spec("order-form"))} className="flex h-[84px] flex-col justify-between rounded-lg bg-accent p-4 text-left text-white transition-colors hover:bg-accent-hover active:bg-accent-hover">
              <ClipboardList className="size-6" />
              <span className="text-[15px] font-semibold leading-tight">Nouvelle commande</span>
            </button>
            <button type="button" onClick={() => open(spec("pay"))} className="flex h-[84px] flex-col justify-between rounded-lg border border-rule-strong p-4 text-left transition-colors hover:bg-surface active:bg-surface">
              <Banknote className="size-6 text-paid" />
              <span className="text-[15px] font-semibold leading-tight">Encaisser un paiement</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2 [&>section]:min-w-0">
        <section>
          <SectionTitle
            action={
              <Link href="/clients?tri=dette" transitionTypes={["nav"]} className="flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                Tous les clients <ChevronRight className="size-4" />
              </Link>
            }
          >
            Ceux qui doivent le plus
          </SectionTitle>
          {debtors.length ? (
            <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule">
              {debtors.map((c) => (
                <li key={c.id}>
                  <Link href={`/clients/${c.id}`} transitionTypes={["nav"]} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface/70 active:bg-surface">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                      <span className="block truncate text-[13px] text-muted">
                        {plural(c.openOrders, "commande")} à payer
                        {c.oldDebt > EPS ? <span className="text-debt"> · {money(c.oldDebt)} anciennes</span> : null}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-[16px] font-semibold text-debt">{money(c.currentDebt + c.oldDebt)}</span>
                    <ChevronRight className="size-4 shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <Empty title="Aucune dette" text="Tous vos clients sont à jour." />
            </Card>
          )}
        </section>

        <section>
          <SectionTitle
            action={
              <Link href="/commandes" transitionTypes={["nav"]} className="flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                Toutes les commandes <ChevronRight className="size-4" />
              </Link>
            }
          >
            Dernières opérations
          </SectionTitle>
          {recent.length ? (
            <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule">
              {recent.map((r) => (
                <li key={`${r.kind}${r.id}`}>
                  {r.kind === "order" ? (
                    <button type="button" onClick={() => open(spec("order", r.o.id))} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface/70 active:bg-surface">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                        <ClipboardList className="size-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium md:text-sm">{r.o.clientName}</span>
                        <span className="block truncate text-[13px] text-muted">
                          Commande {r.o.number} · {fmtDate(r.o.date)}
                        </span>
                      </span>
                      <span className="tnum shrink-0 font-semibold">{money(r.o.total)}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => open(r.p.orderId ? spec("order", r.p.orderId) : spec("payment-form", r.p.id))}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface/70 active:bg-surface"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paid-soft text-paid">
                        <Banknote className="size-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium md:text-sm">{r.p.clientName}</span>
                        <span className="block truncate text-[13px] text-muted">
                          {methodLabel(r.p.method)} · {fmtDate(r.p.date)} à {time(r.p.createdAt)}
                        </span>
                      </span>
                      <span className="tnum shrink-0 font-semibold text-paid">+{money(r.p.amount)}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <Empty title="Rien pour l'instant" text="Les commandes et paiements enregistrés apparaîtront ici." />
            </Card>
          )}
        </section>
      </div>
    </Page>
  );
}

function DebtLink({ href, label, hint, value, count, tone }: { href: string; label: string; hint: string; value: number; count: number; tone: "due" | "debt" }) {
  return (
    <Link
      href={href}
      transitionTypes={["nav"]}
      className={cn("group flex flex-col rounded-lg p-3.5 transition-colors", tone === "debt" ? "bg-debt-soft hover:bg-debt-soft/70" : "bg-due-soft hover:bg-due-soft/70")}
    >
      <span className={cn("flex items-center justify-between gap-2 text-[13px] font-semibold leading-tight", tone === "debt" ? "text-debt" : "text-due")}>
        {label}
        <ArrowRight className="size-4 opacity-60 transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className={cn("tnum mt-1 whitespace-nowrap text-[17px] font-semibold md:text-[20px]", tone === "debt" ? "text-debt" : "text-due")}>{money(value)}</span>
      <span className="text-[12px] text-muted">
        {plural(count, "commande")} · {hint}
      </span>
    </Link>
  );
}

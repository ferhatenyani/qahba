"use client";

import * as React from "react";
import Link from "next/link";
import { Banknote, CalendarPlus, Check, ClipboardList, Package, Plus, Store, Truck } from "lucide-react";
import { Amount, Badge, Button, Progress, cn } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { spec, useApp } from "@/components/app/provider";
import { setVisitStatus } from "@/server/actions";
import { date as fmtDate, money, monthShort, qty } from "@/lib/format";
import { labelOf, PAY_STATE, PAYMENT_METHODS, toneOf } from "@/lib/labels";
import type { PayState } from "@/lib/types";

export type DashboardData = {
  today: string;
  receivable: number;
  overdue: number;
  debtors: number;
  salesMonth: number;
  collectedMonth: number;
  commissionMonth: number;
  ordersMonth: number;
  target: number | null;
  chart: { month: string; sales: number; collected: number }[];
  topDebtors: { id: number; name: string; city: string | null; balance: number; overdue: number; days: number; phone: string | null }[];
  visitsToday: { id: number; clientId: number; clientName: string; city: string | null; balance: number; notes: string | null }[];
  visitsUpcoming: number;
  overdueOrders: { id: number; number: string; clientName: string; balance: number; days: number }[];
  cheques: { id: number; clientName: string; amount: number; method: string; reference: string | null; dueDate: string }[];
  dueSoon: { id: number; number: string; clientName: string; balance: number; dueDate: string }[];
  toDeliver: number;
  lowStock: { id: number; name: string; stock: number; unitsPerCarton: number }[];
  recent: { id: number; number: string; clientName: string; date: string; total: number; balance: number; payState: PayState }[];
  empty: boolean;
};

export function DashboardView({ data }: { data: DashboardData }) {
  const { open, mutated } = useApp();
  const todayLabel = fmtDate(data.today, "day");
  const pct = data.target ? (data.salesMonth / data.target) * 100 : 0;
  const todo = data.overdueOrders.length + data.cheques.length + data.dueSoon.length;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm capitalize text-muted">{todayLabel}</p>
          <h1 className="mt-0.5 text-[24px] font-bold tracking-[-0.02em] md:text-[28px]">Tableau de bord</h1>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button variant="primary" onClick={() => open(spec("order-form"))}>
            <ClipboardList /> Commande
          </Button>
          <Button onClick={() => open(spec("payment-form"))}>
            <Banknote /> Encaisser
          </Button>
          <Button onClick={() => open(spec("visit-form"))}>
            <CalendarPlus /> Visite
          </Button>
          <Button onClick={() => open(spec("client-form"))}>
            <Store /> Client
          </Button>
        </div>
      </div>

      {data.empty ? <GettingStarted /> : null}

      {/* Money at a glance — receivables lead */}
      <section className="grid grid-cols-2 overflow-hidden rounded-md border border-rule lg:grid-cols-4">
        <Link href="/creances" className="col-span-2 flex flex-col justify-between gap-3 border-b border-rule p-4 hover:bg-surface md:p-5 lg:col-span-1 lg:border-b-0 lg:border-r">
          <span className="text-[13px] font-medium text-muted">À recevoir</span>
          <span className={cn("tnum whitespace-nowrap text-[30px] font-bold leading-none tracking-[-0.02em] lg:text-[28px] xl:text-[34px]", data.receivable > 0 ? "text-debt" : "text-ink")}>{money(Math.round(data.receivable))}</span>
          <span className="text-[13px] text-muted">
            {data.debtors} client{data.debtors > 1 ? "s" : ""}
            {data.overdue > 0 ? (
              <>
                , dont <span className="font-medium text-debt">{money(data.overdue)} en retard</span>
              </>
            ) : null}
          </span>
        </Link>
        <Kpi label="Ventes du mois" value={money(data.salesMonth)} className="border-r border-rule">
          {data.target ? (
            <div className="flex flex-col gap-1.5">
              <Progress value={pct} tone={pct >= 100 ? "paid" : "accent"} />
              <span className="text-[12px] text-muted">
                {Math.round(pct)} % de l&apos;objectif ({money(data.target)})
              </span>
            </div>
          ) : (
            <Link href="/statistiques" className="text-[12px] text-accent hover:underline">
              Fixer un objectif
            </Link>
          )}
        </Kpi>
        <Kpi label="Encaissé ce mois" value={money(data.collectedMonth)} className="border-t border-rule lg:border-r lg:border-t-0">
          <span className="text-[12px] text-muted">{data.ordersMonth} commande{data.ordersMonth > 1 ? "s" : ""} ce mois</span>
        </Kpi>
        <Kpi label="Ma commission du mois" value={money(data.commissionMonth)} className="border-t border-rule lg:border-t-0">
          <Link href="/statistiques" className="text-[12px] text-accent hover:underline">
            Voir le détail
          </Link>
        </Kpi>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8">
        {/* Left: what needs action */}
        <div className="flex flex-col gap-6">
          <Panel title="Visites du jour" action={<Link href="/tournees" className="text-[13px] font-medium text-accent hover:underline">Tournées</Link>}>
            {data.visitsToday.length === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">
                Aucune visite prévue aujourd&apos;hui
                {data.visitsUpcoming ? `, ${data.visitsUpcoming} dans les 7 prochains jours.` : "."}{" "}
                <button type="button" className="font-medium text-accent hover:underline" onClick={() => open(spec("visit-form"))}>
                  Planifier
                </button>
              </p>
            ) : (
              <ul className="divide-y divide-rule">
                {data.visitsToday.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 px-4 py-2.5">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(spec("client", v.clientId))}>
                      <span className="block truncate text-sm font-medium">{v.clientName}</span>
                      <span className="block truncate text-[13px] text-muted">{[v.city, v.notes].filter(Boolean).join(", ") || " "}</span>
                    </button>
                    {v.balance > 0.005 ? <Amount value={v.balance} tone="debt" className="shrink-0 text-[13px]" /> : null}
                    <Button size="sm" variant="ghost" className="hidden sm:inline-flex" onClick={() => open(spec("order-form", "new", { client: v.clientId }))}>
                      Commande
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="secondary"
                      aria-label="Marquer la visite comme faite"
                      onClick={async () => {
                        if (report(await setVisitStatus([v.id], "faite"))) mutated();
                      }}
                    >
                      <Check />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="À relancer" count={todo}>
            {todo === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">Aucun retard ni échéance cette semaine.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {data.overdueOrders.map((o) => (
                  <Row key={`o${o.id}`} onClick={() => open(spec("order", o.id))} title={o.clientName} sub={`${o.number}, en retard de ${o.days} j`} right={<Amount value={o.balance} tone="debt" strong />} tag={<Badge tone="debt">Retard</Badge>} />
                ))}
                {data.cheques.map((p) => (
                  <Row
                    key={`p${p.id}`}
                    onClick={() => open(spec("payment-form", p.id))}
                    title={p.clientName}
                    sub={`${labelOf(PAYMENT_METHODS, p.method)}${p.reference ? ` n° ${p.reference}` : ""} à encaisser le ${fmtDate(p.dueDate)}`}
                    right={<span className="tnum font-medium text-due">{money(p.amount)}</span>}
                    tag={<Badge tone="due">{p.dueDate < data.today ? "À déposer" : "Échéance"}</Badge>}
                  />
                ))}
                {data.dueSoon.map((o) => (
                  <Row key={`d${o.id}`} onClick={() => open(spec("order", o.id))} title={o.clientName} sub={`${o.number}, échéance le ${fmtDate(o.dueDate)}`} right={<span className="tnum font-medium">{money(o.balance)}</span>} tag={<Badge>Bientôt</Badge>} />
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Dernières commandes" action={<Link href="/commandes" className="text-[13px] font-medium text-accent hover:underline">Tout voir</Link>}>
            {data.recent.length === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">Aucune commande pour l&apos;instant.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {data.recent.map((o) => (
                  <Row
                    key={o.id}
                    onClick={() => open(spec("order", o.id))}
                    title={o.clientName}
                    sub={`${o.number}, ${fmtDate(o.date)}`}
                    right={<span className="tnum font-medium">{money(o.total)}</span>}
                    tag={<Badge tone={toneOf(PAY_STATE, o.payState)}>{labelOf(PAY_STATE, o.payState)}</Badge>}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {/* Right: overview */}
        <div className="flex flex-col gap-6">
          <Panel title="Plus gros débiteurs" action={<Link href="/creances" className="text-[13px] font-medium text-accent hover:underline">Créances</Link>}>
            {data.topDebtors.length === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">Personne ne vous doit d&apos;argent.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {data.topDebtors.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => open(spec("client", c.id))} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{c.name}</p>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full bg-debt" style={{ width: `${Math.max(4, (c.balance / data.topDebtors[0].balance) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="text-right">
                        <Amount value={c.balance} tone="debt" strong className="text-sm" />
                        <p className="text-[12px] text-muted">{c.days ? `retard ${c.days} j` : "non échu"}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Ventes et encaissements, 6 mois">
            <MiniChart data={data.chart} />
          </Panel>

          <div className="grid grid-cols-2 gap-3">
            <Link href="/commandes" className="flex flex-col gap-1 rounded-md border border-rule p-4 hover:bg-surface">
              <Truck className="size-5 text-muted" />
              <span className="tnum text-[22px] font-bold">{data.toDeliver}</span>
              <span className="text-[13px] text-muted">commande{data.toDeliver > 1 ? "s" : ""} à livrer</span>
            </Link>
            <Link href="/produits" className="flex flex-col gap-1 rounded-md border border-rule p-4 hover:bg-surface">
              <Package className={cn("size-5", data.lowStock.length ? "text-due" : "text-muted")} />
              <span className={cn("tnum text-[22px] font-bold", data.lowStock.length ? "text-due" : "")}>{data.lowStock.length}</span>
              <span className="text-[13px] text-muted">produit{data.lowStock.length > 1 ? "s" : ""} en stock bas</span>
            </Link>
          </div>
          {data.lowStock.length ? (
            <ul className="-mt-3 divide-y divide-rule rounded-md border border-rule">
              {data.lowStock.slice(0, 5).map((p) => (
                <Row key={p.id} onClick={() => open(spec("product", p.id))} title={p.name} right={<span className="tnum text-[13px] font-medium text-due">{qty(p.stock, p.unitsPerCarton)}</span>} />
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, children, className }: { label: string; value: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col justify-between gap-2 p-4 md:p-5", className)}>
      <span className="text-[13px] font-medium text-muted">{label}</span>
      <span className="tnum text-[20px] font-bold leading-none tracking-[-0.01em] md:text-[22px]">{value}</span>
      {children}
    </div>
  );
}

function Panel({ title, count, action, children }: { title: string; count?: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-md border border-rule">
      <div className="flex items-center justify-between border-b border-rule px-4 py-3">
        <h2 className="text-[15px] font-semibold">
          {title}
          {count ? <span className="tnum ml-1.5 text-[13px] font-medium text-muted">{count}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ onClick, title, sub, right, tag }: { onClick: () => void; title: string; sub?: string; right?: React.ReactNode; tag?: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {sub ? <p className="truncate text-[13px] text-muted">{sub}</p> : null}
        </div>
        {tag ? <span className="hidden sm:block">{tag}</span> : null}
        <span className="shrink-0 text-sm">{right}</span>
      </button>
    </li>
  );
}

function MiniChart({ data }: { data: { month: string; sales: number; collected: number }[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.sales, d.collected]));
  const [hover, setHover] = React.useState<number | null>(null);
  const h = hover ?? data.length - 1;
  return (
    <div className="px-4 pb-4 pt-3">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
        <span className="font-medium capitalize">{monthShort(data[h].month)}</span>
        <span className="flex gap-4">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-accent" /> Ventes <span className="tnum font-semibold">{money(data[h].sales)}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-paid" /> Encaissé <span className="tnum font-semibold">{money(data[h].collected)}</span>
          </span>
        </span>
      </div>
      <div className="flex h-[140px] items-end gap-2" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.month}
            type="button"
            aria-label={`${monthShort(d.month)} : ventes ${money(d.sales)}, encaissé ${money(d.collected)}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            className={cn("flex h-full flex-1 flex-col justify-end gap-1.5 rounded-[4px] px-0.5", i === h && "bg-surface")}
          >
            <div className="flex flex-1 items-end justify-center gap-[3px]">
              <div className="w-full max-w-[16px] rounded-t-[3px] bg-accent" style={{ height: `${(d.sales / max) * 100}%`, minHeight: d.sales ? 2 : 0 }} />
              <div className="w-full max-w-[16px] rounded-t-[3px] bg-paid" style={{ height: `${(d.collected / max) * 100}%`, minHeight: d.collected ? 2 : 0 }} />
            </div>
            <span className={cn("text-center text-[11px] capitalize", i === h ? "font-semibold text-ink" : "text-muted")}>{monthShort(d.month)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function GettingStarted() {
  const { open } = useApp();
  const steps = [
    { title: "Renseignez votre entreprise", text: "Nom et téléphone apparaissent sur les bons et relevés PDF.", action: <Link href="/parametres" className="text-sm font-medium text-accent hover:underline">Paramètres</Link> },
    { title: "Ajoutez vos produits", text: "Lave-sol, shampoing, javel… avec le prix et le nombre d'unités par carton.", action: <button type="button" onClick={() => open(spec("product-form"))} className="text-sm font-medium text-accent hover:underline">Ajouter un produit</button> },
    { title: "Ajoutez vos clients", text: "Un par un ou en important votre fichier Excel depuis la page Clients.", action: <button type="button" onClick={() => open(spec("client-form"))} className="text-sm font-medium text-accent hover:underline">Ajouter un client</button> },
    { title: "Prenez une commande", text: "Le reste à payer et les retards se calculent tout seuls.", action: <button type="button" onClick={() => open(spec("order-form"))} className="text-sm font-medium text-accent hover:underline">Nouvelle commande</button> },
  ];
  return (
    <section className="rounded-md border border-accent-line bg-accent-soft/50 p-4 md:p-5">
      <h2 className="text-[15px] font-semibold">Pour commencer</h2>
      <ol className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="tnum flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[12px] font-semibold text-white">{i + 1}</span>
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold">{s.title}</p>
              <p className="text-[13px] text-muted">{s.text}</p>
              {s.action}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}


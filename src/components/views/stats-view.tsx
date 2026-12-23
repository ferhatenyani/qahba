"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, FileSpreadsheet, Pencil } from "lucide-react";
import { Button, NumberInput, Progress, Segmented, cn, toNumber } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { saveTarget } from "@/server/actions";
import { exportExcel } from "@/lib/export";
import { money, monthLabel, monthShort, qty } from "@/lib/format";

export type StatsData = {
  period: "12m" | "annee" | "annee-1";
  year: number;
  currentMonth: string;
  perMonth: { month: string; sales: number; orders: number; collected: number; commission: number; expenses: number; target: number | null }[];
  topProducts: { name: string; units: number; sales: number; perCarton: number }[];
  topClients: { id: number; name: string; sales: number; orders: number }[];
  cities: { city: string; sales: number; clients: number }[];
  defaultCommission: number;
};

export function StatsView({ data }: { data: StatsData }) {
  const router = useRouter();
  const { open } = useApp();
  const t = data.perMonth.reduce(
    (a, m) => ({ sales: a.sales + m.sales, collected: a.collected + m.collected, commission: a.commission + m.commission, expenses: a.expenses + m.expenses, orders: a.orders + m.orders }),
    { sales: 0, collected: 0, commission: 0, expenses: 0, orders: 0 },
  );
  const net = t.commission - t.expenses;

  const exportAll = () =>
    exportExcel("statistiques", [
      {
        name: "Par mois",
        headers: ["Mois", "Ventes", "Commandes", "Encaissé", "Objectif", "Commission", "Dépenses", "Gain net"],
        rows: data.perMonth.map((m) => [monthLabel(m.month), m.sales, m.orders, m.collected, m.target, m.commission, m.expenses, m.commission - m.expenses]),
      },
      { name: "Produits", headers: ["Produit", "Unités", "Ventes"], rows: data.topProducts.map((p) => [p.name, p.units, p.sales]) },
      { name: "Clients", headers: ["Client", "Commandes", "Ventes"], rows: data.topClients.map((c) => [c.name, c.orders, c.sales]) },
      { name: "Villes", headers: ["Ville", "Clients", "Ventes"], rows: data.cities.map((c) => [c.city, c.clients, c.sales]) },
    ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistiques"
        actions={
          <>
            <Segmented
              value={data.period}
              onChange={(v) => router.push(v === "12m" ? "/statistiques" : `/statistiques?periode=${v}`)}
              options={[
                { value: "12m", label: "12 mois" },
                { value: "annee", label: String(data.year) },
                { value: "annee-1", label: String(data.year - 1) },
              ]}
            />
            <Button size="icon" aria-label="Exporter en Excel" onClick={exportAll}>
              <FileSpreadsheet />
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 overflow-hidden rounded-md border border-rule md:grid-cols-4">
        <Kpi label="Ventes" value={money(t.sales)} sub={`${t.orders} commandes`} />
        <Kpi label="Encaissé" value={money(t.collected)} sub={t.sales ? `${Math.round((t.collected / t.sales) * 100)} % des ventes` : "—"} className="border-l border-rule" />
        <Kpi label="Ma commission" value={money(t.commission)} sub={`Taux par défaut ${data.defaultCommission} %`} className="border-t border-rule md:border-l md:border-t-0" />
        <Kpi label="Gain net" value={money(net)} sub={`après ${money(t.expenses)} de dépenses`} className="border-l border-t border-rule md:border-t-0" valueClass={net < 0 ? "text-debt" : "text-paid"} />
      </section>

      <Panel title="Ventes et encaissements par mois">
        <BarChart data={data.perMonth} current={data.currentMonth} />
      </Panel>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Panel title="Objectifs de vente" sub="Touchez un montant pour le modifier.">
          <TargetsTable months={data.perMonth} current={data.currentMonth} />
        </Panel>
        <Panel title="Commission et dépenses" sub={<Link href="/depenses" className="text-accent hover:underline">Voir les dépenses</Link>}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-rule text-[12px] text-muted">
                <th className="px-4 py-2 text-left font-medium">Mois</th>
                <th className="px-2 py-2 text-right font-medium">Commission</th>
                <th className="px-2 py-2 text-right font-medium">Dépenses</th>
                <th className="px-4 py-2 text-right font-medium">Net</th>
              </tr>
            </thead>
            <tbody>
              {[...data.perMonth].reverse().map((m) => {
                const n = m.commission - m.expenses;
                return (
                  <tr key={m.month} className="border-b border-rule last:border-0">
                    <td className="px-4 py-2 capitalize">{monthShort(m.month)} {m.month.slice(2, 4)}</td>
                    <td className="tnum px-2 py-2 text-right">{money(m.commission)}</td>
                    <td className="tnum px-2 py-2 text-right text-muted">{m.expenses ? `- ${money(m.expenses)}` : "—"}</td>
                    <td className={cn("tnum px-4 py-2 text-right font-semibold", n < 0 ? "text-debt" : "")}>{money(n)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Panel title="Produits les plus vendus">
          <RankList items={data.topProducts.map((p) => ({ key: p.name, label: p.name, sub: qty(p.units, p.perCarton), value: p.sales }))} />
        </Panel>
        <Panel title="Meilleurs clients">
          <RankList items={data.topClients.map((c) => ({ key: String(c.id), label: c.name, sub: `${c.orders} commande${c.orders > 1 ? "s" : ""}`, value: c.sales, onClick: () => open(spec("client", c.id)) }))} />
        </Panel>
        <Panel title="Ventes par ville">
          <RankList items={data.cities.map((c) => ({ key: c.city, label: c.city, sub: `${c.clients} client${c.clients > 1 ? "s" : ""}`, value: c.sales }))} />
        </Panel>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, className, valueClass }: { label: string; value: string; sub: string; className?: string; valueClass?: string }) {
  return (
    <div className={cn("flex flex-col gap-1 p-4 md:p-5", className)}>
      <span className="text-[13px] font-medium text-muted">{label}</span>
      <span className={cn("tnum text-[20px] font-bold tracking-[-0.01em] md:text-[24px]", valueClass)}>{value}</span>
      <span className="text-[12px] text-muted">{sub}</span>
    </div>
  );
}

function Panel({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-md border border-rule">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-4 py-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {sub ? <span className="text-[13px] text-muted">{sub}</span> : null}
      </div>
      {children}
    </section>
  );
}

function BarChart({ data, current }: { data: StatsData["perMonth"]; current: string }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.sales, d.collected, d.target ?? 0]));
  const [hover, setHover] = React.useState<number | null>(null);
  const idx = hover ?? Math.max(0, data.findIndex((d) => d.month === current));
  const h = data[idx] ?? data[data.length - 1];
  const ticks = [0, 0.5, 1].map((f) => max * f);
  return (
    <div className="px-4 pb-4 pt-3">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3 text-[13px]">
        <span className="text-[15px] font-semibold">{monthLabel(h.month)}</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <Legend color="bg-accent" label="Ventes" value={money(h.sales)} />
          <Legend color="bg-paid" label="Encaissé" value={money(h.collected)} />
          {h.target ? <Legend color="bg-ink" label="Objectif" value={money(h.target)} line /> : null}
        </span>
      </div>
      <div className="relative flex h-[220px] gap-1 pl-12 md:gap-2" onMouseLeave={() => setHover(null)}>
        <div className="pointer-events-none absolute inset-y-0 left-0 right-0 flex flex-col-reverse justify-between pb-6">
          {ticks.map((tv) => (
            <div key={tv} className="flex items-center gap-2">
              <span className="tnum w-10 text-right text-[11px] text-faint">{tv >= 1e6 ? `${(tv / 1e6).toFixed(1)} M` : tv >= 1e3 ? `${Math.round(tv / 1e3)} k` : Math.round(tv)}</span>
              <span className="h-px flex-1 bg-rule" />
            </div>
          ))}
        </div>
        {data.map((d, i) => (
          <button
            key={d.month}
            type="button"
            aria-label={`${monthLabel(d.month)} : ventes ${money(d.sales)}, encaissé ${money(d.collected)}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            className={cn("relative z-[1] flex h-full flex-1 flex-col justify-end rounded-[4px]", i === idx && "bg-surface/70")}
          >
            <div className="relative flex flex-1 items-end justify-center gap-[2px] px-0.5">
              <div className="w-full max-w-[18px] rounded-t-[3px] bg-accent" style={{ height: `${(d.sales / max) * 100}%`, minHeight: d.sales ? 2 : 0 }} />
              <div className="w-full max-w-[18px] rounded-t-[3px] bg-paid" style={{ height: `${(d.collected / max) * 100}%`, minHeight: d.collected ? 2 : 0 }} />
              {d.target ? <div className="absolute inset-x-0.5 h-0.5 rounded-full bg-ink" style={{ bottom: `${(d.target / max) * 100}%` }} /> : null}
            </div>
            <span className={cn("h-6 pt-1.5 text-center text-[11px] capitalize", i === idx ? "font-semibold text-ink" : "text-muted")}>{monthShort(d.month)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Legend({ color, label, value, line }: { color: string; label: string; value: string; line?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn(line ? "h-0.5 w-3" : "size-2.5 rounded-[3px]", color)} />
      {label} <span className="tnum font-semibold">{value}</span>
    </span>
  );
}

function TargetsTable({ months, current }: { months: StatsData["perMonth"]; current: string }) {
  const { mutated } = useApp();
  const [editing, setEditing] = React.useState<string | null>(null);
  const [val, setVal] = React.useState("");
  const save = async (m: string) => {
    if (report(await saveTarget(m, val === "" ? null : toNumber(val)))) mutated();
    setEditing(null);
  };
  return (
    <ul className="divide-y divide-rule">
      {[...months].reverse().map((m) => {
        const pct = m.target ? (m.sales / m.target) * 100 : 0;
        return (
          <li key={m.month} className="flex items-center gap-3 px-4 py-2.5">
            <span className={cn("w-16 shrink-0 text-sm capitalize", m.month === current && "font-semibold")}>
              {monthShort(m.month)} {m.month.slice(2, 4)}
            </span>
            <div className="min-w-0 flex-1">
              {m.target ? (
                <div className="flex items-center gap-2">
                  <Progress value={pct} tone={pct >= 100 ? "paid" : "accent"} />
                  <span className={cn("tnum w-11 shrink-0 text-right text-[12px]", pct >= 100 ? "font-semibold text-paid" : "text-muted")}>{Math.round(pct)} %</span>
                </div>
              ) : (
                <span className="text-[13px] text-faint">Pas d&apos;objectif</span>
              )}
              <span className="tnum text-[12px] text-muted">{money(m.sales)} vendus</span>
            </div>
            {editing === m.month ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  save(m.month);
                }}
              >
                <NumberInput autoFocus value={val} onChange={setVal} suffix="DA" className="w-[140px]" inputClassName="h-8 md:h-8" />
                <Button type="submit" size="icon-sm" variant="primary" aria-label="Enregistrer l'objectif">
                  <Check />
                </Button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditing(m.month);
                  setVal(m.target ? String(m.target) : "");
                }}
                className="group flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-sm hover:bg-surface"
              >
                <span className="tnum font-medium">{m.target ? money(m.target) : "Fixer"}</span>
                <Pencil className="size-3.5 text-faint group-hover:text-accent" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RankList({ items }: { items: { key: string; label: string; sub: string; value: number; onClick?: () => void }[] }) {
  if (!items.length) return <p className="px-4 py-6 text-sm text-muted">Pas de ventes sur cette période.</p>;
  const max = items[0].value || 1;
  return (
    <ul className="divide-y divide-rule">
      {items.map((it) => {
        const Comp = it.onClick ? "button" : "div";
        return (
          <li key={it.key}>
            <Comp type={it.onClick ? "button" : undefined} onClick={it.onClick} className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left", it.onClick && "hover:bg-surface")}>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{it.label}</span>
                  <span className="tnum shrink-0 text-sm font-semibold">{money(it.value)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(it.value / max) * 100}%` }} />
                  </div>
                  <span className="shrink-0 text-[12px] text-muted">{it.sub}</span>
                </div>
              </div>
            </Comp>
          </li>
        );
      })}
    </ul>
  );
}

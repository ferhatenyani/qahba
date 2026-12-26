"use client";

import * as React from "react";
import Link from "next/link";
import { ChartColumn, Download, Table2 } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { useData } from "@/components/app/provider";
import { BarChart, ChartTable } from "@/components/app/bar-chart";
import { Button, Card, Progress, Segmented, SectionTitle, Stat, cn } from "@/components/ui/core";
import { PeriodPicker, rangeText, usePeriod } from "@/components/ui/period";
import { report } from "@/components/ui/toast";
import { money, pct, plural } from "@/lib/format";
import { methodLabel } from "@/lib/labels";
import { EPS } from "@/lib/ledger";
import { aging, autoGranularity, computeStats, resolveRange, type Granularity } from "@/lib/stats";
import { exportExcel } from "@/lib/export";

export function StatsView() {
  const { L } = useData();
  const [period, setPeriod] = usePeriod("stats", "month");
  const [gran, setGran] = React.useState<Granularity | "auto">("auto");
  const [asTable, setAsTable] = React.useState(false);
  const [allClients, setAllClients] = React.useState(false);

  const range = resolveRange(L, period);
  const g = gran === "auto" ? autoGranularity(range.from, range.to) : gran;
  const s = React.useMemo(() => computeStats(L, period, g), [L, period, g]);
  const ag = React.useMemo(() => aging(L), [L]);
  const agTotal = ag.reduce((n, b) => n + b.amount, 0);
  const methodTotal = s.byMethod.reduce((n, m) => n + m.amount, 0);

  const exportPeriod = () =>
    exportExcel(`statistiques-${s.range.from}-${s.range.to}`, [
      {
        name: "Résumé",
        headers: ["Indicateur", "Valeur"],
        rows: [
          ["Période", rangeText(s.range.from, s.range.to, L.today)],
          ["Commandé", s.ordered],
          ["Nombre de commandes", s.orderCount],
          ["Commande moyenne", s.averageOrder],
          ["Encaissé", s.collected],
          ["Payé sur les commandes de la période", s.periodOrdersPaid],
          ["Reste à payer sur ces commandes", s.periodOrdersOwed],
          ["Taux de recouvrement (%)", Math.round(s.recoveryRate)],
          ["Clients actifs", s.activeClients],
        ],
      },
      {
        name: "Clients",
        headers: ["Client", "Commandes", "Commandé", "Encaissé", "Reste sur la période"],
        rows: s.topClients.map((c) => [c.name, c.orders, c.ordered, c.collected, c.owed]),
        numFmt: { 2: '#,##0.## "DA"', 3: '#,##0.## "DA"', 4: '#,##0.## "DA"' },
      },
      {
        name: "Évolution",
        headers: ["Du", "Au", "Commandes", "Commandé", "Encaissé"],
        rows: s.series.map((b) => [b.from, b.to, b.orders, b.ordered, b.collected]),
        numFmt: { 3: '#,##0.## "DA"', 4: '#,##0.## "DA"' },
      },
    ]).catch(() => report({ ok: false, error: "L'export a échoué." }));

  const clients = allClients ? s.topClients : s.topClients.slice(0, 8);

  return (
    <Page>
      <PageHeader
        title="Statistiques"
        description="Chiffres calculés à partir des commandes et des paiements enregistrés."
        actions={
          <Button className="hidden md:inline-flex" onClick={exportPeriod}>
            <Download /> Excel
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <PeriodPicker value={period} onChange={setPeriod} />
        <Segmented
          size="sm"
          value={gran}
          onChange={setGran}
          options={[
            { value: "auto", label: "Auto" },
            { value: "day", label: "Par jour" },
            { value: "week", label: "Par semaine" },
            { value: "month", label: "Par mois" },
          ]}
        />
      </div>

      {/* Key numbers for the period */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <Stat label="Commandé" value={s.ordered} sub={plural(s.orderCount, "commande")} />
        </Card>
        <Card className="p-4">
          <Stat label="Encaissé" value={s.collected} tone="paid" sub={plural(s.paymentCount, "paiement")} />
        </Card>
        <Card className="p-4">
          <Stat label="Reste à payer" value={s.periodOrdersOwed} tone={s.periodOrdersOwed > EPS ? "debt" : "plain"} sub="sur les commandes de la période" />
        </Card>
        <Card className="p-4">
          <p className="text-[13px] font-medium text-muted">Taux de recouvrement</p>
          <p className="tnum mt-1 text-[21px] font-semibold leading-tight md:text-[22px]">{s.ordered > EPS ? pct(s.recoveryRate) : "—"}</p>
          <div className="mt-2">
            <Progress value={s.recoveryRate} tone={s.recoveryRate >= 99.5 ? "paid" : "accent"} />
          </div>
          <p className="mt-1.5 text-[12px] text-muted">déjà payé sur ce qui a été commandé</p>
        </Card>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniStat label="Commande moyenne" value={money(s.averageOrder)} />
        <MiniStat label="Clients qui ont commandé" value={String(s.activeClients)} />
        <MiniStat label="Nouveaux clients" value={String(s.newClients)} sub="ajoutés sur la période" />
        <MiniStat label="Total dû aujourd'hui" value={money(L.totals.debt)} sub="tous clients confondus" tone="debt" />
      </div>

      {/* Evolution */}
      <Card className="mt-5 p-4 md:p-5">
        <SectionTitle
          action={
            <Button size="sm" variant="ghost" onClick={() => setAsTable((v) => !v)}>
              {asTable ? <ChartColumn /> : <Table2 />} {asTable ? "Graphique" : "Tableau"}
            </Button>
          }
        >
          Commandé et encaissé
        </SectionTitle>
        {asTable ? <ChartTable data={s.series} granularity={g} /> : <BarChart data={s.series} granularity={g} />}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Aging */}
        <Card className="p-4 md:p-5">
          <SectionTitle>Ce qui reste dû aujourd&apos;hui</SectionTitle>
          <p className="-mt-2 mb-4 text-[13px] text-muted">Selon l&apos;âge de la commande. Ne dépend pas de la période choisie.</p>
          <p className="tnum text-[26px] font-semibold tracking-[-0.02em] text-debt">{money(agTotal)}</p>
          {agTotal > EPS ? (
            <div className="mt-3 flex h-3 gap-[2px] overflow-hidden rounded-full">
              {ag.map((b, i) =>
                b.amount > EPS ? <span key={b.key} style={{ width: `${(b.amount / agTotal) * 100}%`, opacity: 0.4 + i * 0.2 }} className={i === 0 ? "bg-due" : "bg-debt"} title={b.label} /> : null,
              )}
            </div>
          ) : null}
          <ul className="mt-4 divide-y divide-rule">
            {ag.map((b, i) => (
              <li key={b.key} className="flex items-center gap-3 py-2.5 text-[14px]">
                <span style={{ opacity: 0.4 + i * 0.2 }} className={cn("size-2.5 shrink-0 rounded-[3px]", i === 0 ? "bg-due" : "bg-debt")} />
                <span className="flex-1">
                  {b.label}
                  {i > 0 ? <span className="text-[12px] text-faint"> · ancienne créance</span> : null}
                </span>
                <span className="text-[13px] text-muted">{plural(b.orders, "commande")}</span>
                <span className="tnum w-28 text-right font-semibold">{money(b.amount)}</span>
              </li>
            ))}
          </ul>
          <Link href="/commandes?onglet=anciennes" transitionTypes={["nav"]} className="mt-2 inline-block text-[13px] font-medium text-accent hover:underline">
            Voir les anciennes créances
          </Link>
        </Card>

        {/* Methods */}
        <Card className="p-4 md:p-5">
          <SectionTitle>Encaissements par mode</SectionTitle>
          {s.byMethod.length ? (
            <ul className="flex flex-col gap-3.5">
              {s.byMethod.map((m) => (
                <li key={m.method}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-medium">{methodLabel(m.method)}</span>
                    <span className="tnum">
                      <span className="font-semibold">{money(m.amount)}</span> <span className="text-[12px] text-muted">· {pct((m.amount / methodTotal) * 100)}</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-paid" style={{ width: `${(m.amount / methodTotal) * 100}%` }} />
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">{plural(m.count, "paiement")}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-[14px] text-muted">Aucun paiement sur la période.</p>
          )}
        </Card>
      </div>

      {/* Clients */}
      <Card className="mt-5 p-4 md:p-5">
        <SectionTitle>Clients sur la période</SectionTitle>
        {s.topClients.length ? (
          <>
            <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="text-left text-[12px] text-muted">
                  <tr className="border-b border-rule">
                    <th className="py-2 pr-3 font-medium">Client</th>
                    <th className="px-3 py-2 text-right font-medium">Commandes</th>
                    <th className="px-3 py-2 text-right font-medium">Commandé</th>
                    <th className="px-3 py-2 text-right font-medium">Encaissé</th>
                    <th className="py-2 pl-3 text-right font-medium">Reste</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {clients.map((c) => (
                    <tr key={c.clientId}>
                      <td className="max-w-[220px] truncate py-2.5 pr-3">
                        <Link href={`/clients/${c.clientId}`} transitionTypes={["nav"]} className="font-medium hover:text-accent hover:underline">
                          {c.name}
                        </Link>
                      </td>
                      <td className="tnum px-3 py-2.5 text-right text-ink-2">{c.orders}</td>
                      <td className="tnum whitespace-nowrap px-3 py-2.5 text-right">{money(c.ordered)}</td>
                      <td className="tnum whitespace-nowrap px-3 py-2.5 text-right text-paid">{money(c.collected)}</td>
                      <td className={cn("tnum whitespace-nowrap py-2.5 pl-3 text-right font-semibold", c.owed > EPS ? "text-debt" : "text-faint")}>{money(c.owed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {s.topClients.length > 8 ? (
              <button type="button" onClick={() => setAllClients((v) => !v)} className="mt-3 text-[13px] font-medium text-accent hover:underline">
                {allClients ? "Afficher moins" : `Afficher les ${s.topClients.length} clients`}
              </button>
            ) : null}
          </>
        ) : (
          <p className="py-8 text-center text-[14px] text-muted">Aucune commande ni paiement sur la période.</p>
        )}
      </Card>
    </Page>
  );
}

function MiniStat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "debt" }) {
  return (
    <div className="rounded-lg bg-surface px-4 py-3">
      <p className="truncate text-[12px] font-medium text-muted">{label}</p>
      <p className={cn("tnum truncate text-[16px] font-semibold", tone === "debt" ? "text-debt" : "text-ink")}>{value}</p>
      {sub ? <p className="truncate text-[12px] text-muted">{sub}</p> : null}
    </div>
  );
}

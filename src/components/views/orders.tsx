"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CircleAlert, ClipboardList, Download, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { spec, useData, useSheets } from "@/components/app/provider";
import { OrderList, SearchBox, TotalsBar } from "@/components/app/parts";
import { Button, Card, Empty, cn } from "@/components/ui/core";
import { PeriodPicker, usePeriod } from "@/components/ui/period";
import { report } from "@/components/ui/toast";
import { inRange } from "@/lib/dates";
import { money, normalize, plural, round2 } from "@/lib/format";
import { EPS, type Order } from "@/lib/ledger";
import { exportOrders } from "@/lib/export";

type Tab = "en-cours" | "anciennes" | "payees" | "toutes";
const TABS: Tab[] = ["toutes", "en-cours", "anciennes", "payees"];

function useTab(): [Tab, (t: Tab) => void] {
  const sp = useSearchParams();
  const raw = sp.get("onglet") as Tab | null;
  const tab = raw && TABS.includes(raw) ? raw : "toutes";
  const set = React.useCallback((t: Tab) => {
    const params = new URLSearchParams(window.location.search);
    if (t === "toutes") params.delete("onglet");
    else params.set("onglet", t);
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, []);
  return [tab, set];
}

export function OrdersView() {
  const { L } = useData();
  const { open } = useSheets();
  const [tab, setTab] = useTab();
  const [q, setQ] = React.useState("");
  const [period, setPeriod] = usePeriod("orders", "all");
  const deferredQ = React.useDeferredValue(q);

  // Search and period apply to every tab; counts follow them.
  const base = React.useMemo(() => {
    const nq = normalize(deferredQ);
    return L.orders.filter((o) => {
      if (!inRange(o.date, period.from, period.to)) return false;
      if (!nq) return true;
      return normalize(`${o.clientName} ${o.number} ${o.notes ?? ""} ${L.clientById.get(o.clientId)?.phone ?? ""}`).includes(nq);
    });
  }, [L, deferredQ, period]);

  const groups = React.useMemo(() => {
    const enCours = base.filter((o) => o.balance > EPS && !o.old);
    const anciennes = base.filter((o) => o.old).sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
    const payees = base.filter((o) => o.balance <= EPS);
    return { toutes: base, "en-cours": enCours, anciennes, payees } satisfies Record<Tab, Order[]>;
  }, [base]);

  const list = groups[tab];
  const totals = React.useMemo(() => {
    const total = round2(list.reduce((n, o) => n + o.total, 0));
    const paid = round2(list.reduce((n, o) => n + o.paid, 0));
    return { total, paid, balance: round2(total - paid) };
  }, [list]);

  const tabs: { value: Tab; label: string; count: number; tone?: "debt" }[] = [
    { value: "toutes", label: "Toutes", count: groups.toutes.length },
    { value: "en-cours", label: "En cours", count: groups["en-cours"].length },
    { value: "anciennes", label: "Anciennes créances", count: groups.anciennes.length, tone: "debt" },
    { value: "payees", label: "Payées", count: groups.payees.length },
  ];

  const filtered = !!deferredQ || period.key !== "all";
  const tabsRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  return (
    <Page>
      <PageHeader
        title="Commandes"
        description={`${plural(L.orders.length, "commande")} au total`}
        actions={
          <>
            <Button
              className="hidden md:inline-flex"
              disabled={!list.length}
              onClick={() =>
                exportOrders(list, tabs.find((t) => t.value === tab)!.label).catch(() => report({ ok: false, error: "L'export a échoué." }))
              }
            >
              <Download /> Excel
            </Button>
            <Button variant="primary" className="hidden md:inline-flex" onClick={() => open(spec("order-form"))}>
              <Plus /> Nouvelle commande
            </Button>
          </>
        }
      />

      {/* Tabs */}
      <div ref={tabsRef} role="tablist" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {tabs.map((t) => {
          const on = tab === t.value;
          return (
            <button
              key={t.value}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => setTab(t.value)}
              className={cn(
                "flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors md:h-9 md:text-[13px]",
                on
                  ? t.tone === "debt"
                    ? "border-debt bg-debt text-white"
                    : "border-ink bg-ink text-white"
                  : t.tone === "debt" && t.count
                    ? "border-debt/30 bg-debt-soft text-debt hover:border-debt/50"
                    : "border-rule-strong text-ink-2 hover:bg-surface",
              )}
            >
              {t.label}
              <span className={cn("tnum rounded-full px-1.5 text-[12px] font-semibold", on ? "bg-white/20" : t.tone === "debt" && t.count ? "bg-debt/10" : "bg-surface-2")}>{t.count}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Client, n° ou détails…" className="md:w-80" />
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>

      {tab === "anciennes" && groups.anciennes.length ? (
        <p className="mb-4 flex items-start gap-2.5 rounded-lg bg-debt-soft px-4 py-3 text-[14px] text-debt">
          <CircleAlert className="mt-0.5 size-[18px] shrink-0" />
          Commandes de plus d&apos;un mois qui ne sont pas encore payées en totalité. Les plus anciennes en premier.
        </p>
      ) : null}

      {list.length ? (
        <TotalsBar
          className="mb-4"
          items={[
            { label: `Total (${list.length})`, value: totals.total },
            { label: "Payé", value: totals.paid, tone: "paid" },
            { label: "Reste à payer", value: totals.balance, tone: totals.balance > EPS ? (tab === "anciennes" ? "debt" : "due") : undefined },
          ]}
        />
      ) : null}

      <div key={tab}>
        <OrderList
          orders={list}
          empty={
            <Card>
              {L.orders.length === 0 ? (
                <Empty
                  icon={<ClipboardList />}
                  title="Aucune commande"
                  text="Enregistrez votre première commande. Vous pourrez créer le client en même temps."
                  action={
                    <Button variant="primary" onClick={() => open(spec("order-form"))}>
                      <Plus /> Nouvelle commande
                    </Button>
                  }
                />
              ) : filtered ? (
                <Empty title="Aucune commande trouvée" text="Essayez une autre recherche ou une autre période." />
              ) : tab === "anciennes" ? (
                <Empty title="Aucune ancienne créance" text={`Aucune commande de plus d'un mois n'attend de paiement.`} />
              ) : tab === "en-cours" ? (
                <Empty title="Rien en attente" text="Toutes les commandes récentes sont payées." />
              ) : (
                <Empty title="Aucune commande payée" text={`Le reste à payer total est de ${money(L.totals.debt)}.`} />
              )}
            </Card>
          }
        />
      </div>
    </Page>
  );
}

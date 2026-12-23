import type { Metadata } from "next";
import { getExpenses, getLedger, getTargets } from "@/server/data";
import { round2 } from "@/lib/format";
import { StatsView, type StatsData } from "@/components/views/stats-view";

export const metadata: Metadata = { title: "Statistiques" };

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const [L, expenses, targets, sp] = await Promise.all([getLedger(), getExpenses(), getTargets(), searchParams]);
  const period = sp.periode === "annee" || sp.periode === "annee-1" ? sp.periode : "12m";
  const y = Number(L.today.slice(0, 4));
  const m0 = Number(L.today.slice(5, 7)) - 1;
  const months: string[] = [];
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  if (period === "12m") for (let i = 11; i >= 0; i--) months.push(ym(new Date(y, m0 - i, 1)));
  else {
    const year = period === "annee" ? y : y - 1;
    const last = period === "annee" ? m0 : 11;
    for (let i = 0; i <= last; i++) months.push(ym(new Date(year, i, 1)));
  }
  const inPeriod = (d: string) => months.includes(d.slice(0, 7));
  const live = L.orders.filter((o) => o.status !== "annulee");
  const counted = L.payments.filter((p) => p.status !== "rejete");
  const targetBy = new Map(targets.map((t) => [t.month, t.amount]));

  const perMonth = months.map((m) => {
    const os = live.filter((o) => o.date.startsWith(m));
    return {
      month: m,
      sales: round2(os.reduce((n, o) => n + o.total, 0)),
      orders: os.length,
      collected: round2(counted.filter((p) => p.date.startsWith(m)).reduce((n, p) => n + p.amount, 0)),
      commission: round2(os.reduce((n, o) => n + o.commission, 0)),
      expenses: round2(expenses.filter((e) => e.date.startsWith(m)).reduce((n, e) => n + e.amount, 0)),
      target: targetBy.get(m) ?? null,
    };
  });

  const orderIds = new Set(live.filter((o) => inPeriod(o.date)).map((o) => o.id));
  const orderById = new Map(L.orders.map((o) => [o.id, o]));
  const prod = new Map<string, { name: string; units: number; sales: number; perCarton: number }>();
  for (const it of L.items) {
    if (!orderIds.has(it.orderId)) continue;
    const o = orderById.get(it.orderId)!;
    const k = it.productId ? `p${it.productId}` : `n${it.productName}`;
    const cur = prod.get(k) ?? { name: it.productName, units: 0, sales: 0, perCarton: it.unitsPerCarton };
    cur.units += it.units;
    cur.sales += it.lineTotal * (1 - o.discountPct / 100);
    prod.set(k, cur);
  }
  const clientAgg = new Map<number, { id: number; name: string; sales: number; orders: number }>();
  const cityAgg = new Map<string, { city: string; sales: number; clients: Set<number> }>();
  for (const o of live) {
    if (!inPeriod(o.date)) continue;
    const c = clientAgg.get(o.clientId) ?? { id: o.clientId, name: o.clientName, sales: 0, orders: 0 };
    c.sales += o.total;
    c.orders += 1;
    clientAgg.set(o.clientId, c);
    const city = o.clientCity || "Sans ville";
    const ca = cityAgg.get(city) ?? { city, sales: 0, clients: new Set<number>() };
    ca.sales += o.total;
    ca.clients.add(o.clientId);
    cityAgg.set(city, ca);
  }

  const data: StatsData = {
    period,
    year: y,
    currentMonth: L.today.slice(0, 7),
    perMonth,
    topProducts: [...prod.values()].sort((a, b) => b.sales - a.sales).slice(0, 10).map((p) => ({ ...p, sales: round2(p.sales) })),
    topClients: [...clientAgg.values()].sort((a, b) => b.sales - a.sales).slice(0, 10).map((c) => ({ ...c, sales: round2(c.sales) })),
    cities: [...cityAgg.values()].sort((a, b) => b.sales - a.sales).slice(0, 10).map((c) => ({ city: c.city, sales: round2(c.sales), clients: c.clients.size })),
    defaultCommission: L.settings.defaultCommission,
  };
  return <StatsView data={data} />;
}

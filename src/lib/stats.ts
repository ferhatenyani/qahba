/**
 * Statistics over a period, built only from the ledger (src/lib/ledger.ts),
 * so every number matches what the lists show.
 */

import { addDays, addMonths, daysBetween, inRange, startOfMonth, startOfWeek } from "./dates.ts";
import { EPS, round2, type Ledger } from "./ledger.ts";

export type Range = { from: string | null; to: string | null };
export type Granularity = "day" | "week" | "month";

export type Bucket = { key: string; from: string; to: string; ordered: number; collected: number; orders: number };

export type PeriodStats = {
  range: { from: string; to: string };
  /** Sum of the totals of orders dated in the period. */
  ordered: number;
  orderCount: number;
  averageOrder: number;
  /** Money received in the period (payment dates), whatever the order's date. */
  collected: number;
  paymentCount: number;
  /** Of the orders dated in the period: how much is already paid, and what is still owed. */
  periodOrdersPaid: number;
  periodOrdersOwed: number;
  /** periodOrdersPaid / ordered, 0–100. */
  recoveryRate: number;
  activeClients: number;
  newClients: number;
  byMethod: { method: string; amount: number; count: number }[];
  topClients: { clientId: number; name: string; ordered: number; collected: number; owed: number; orders: number }[];
  series: Bucket[];
  granularity: Granularity;
};

export type AgingBucket = { key: string; label: string; amount: number; orders: number };

/** The first day with data, used when the period is "Tout". */
export function firstDay(L: Ledger) {
  let first = L.today;
  for (const o of L.orders) if (o.date < first) first = o.date;
  for (const p of L.payments) if (p.date < first) first = p.date;
  return first;
}

export function resolveRange(L: Ledger, r: Range) {
  const from = r.from ?? firstDay(L);
  const to = r.to ?? L.today;
  return from <= to ? { from, to } : { from: to, to: from };
}

export function autoGranularity(from: string, to: string): Granularity {
  const days = daysBetween(from, to) + 1;
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  return "month";
}

function bucketStart(iso: string, g: Granularity) {
  return g === "day" ? iso : g === "week" ? startOfWeek(iso) : startOfMonth(iso);
}

function nextBucket(iso: string, g: Granularity) {
  return g === "day" ? addDays(iso, 1) : g === "week" ? addDays(iso, 7) : addMonths(iso, 1);
}

export function computeStats(L: Ledger, r: Range, granularity?: Granularity): PeriodStats {
  const range = resolveRange(L, r);
  const g = granularity ?? autoGranularity(range.from, range.to);
  const orders = L.orders.filter((o) => inRange(o.date, range.from, range.to));
  const payments = L.payments.filter((p) => inRange(p.date, range.from, range.to));

  const ordered = round2(orders.reduce((n, o) => n + o.total, 0));
  const collected = round2(payments.reduce((n, p) => n + p.amount, 0));
  const periodOrdersPaid = round2(orders.reduce((n, o) => n + o.paid, 0));
  const periodOrdersOwed = round2(orders.reduce((n, o) => n + o.balance, 0));

  const methods = new Map<string, { amount: number; count: number }>();
  for (const p of payments) {
    const m = methods.get(p.method) ?? { amount: 0, count: 0 };
    m.amount = round2(m.amount + p.amount);
    m.count++;
    methods.set(p.method, m);
  }

  const per = new Map<number, { ordered: number; collected: number; owed: number; orders: number }>();
  const row = (id: number) => {
    let x = per.get(id);
    if (!x) per.set(id, (x = { ordered: 0, collected: 0, owed: 0, orders: 0 }));
    return x;
  };
  for (const o of orders) {
    const x = row(o.clientId);
    x.ordered = round2(x.ordered + o.total);
    x.owed = round2(x.owed + o.balance);
    x.orders++;
  }
  for (const p of payments) {
    const x = row(p.clientId);
    x.collected = round2(x.collected + p.amount);
  }

  // Series: every bucket from the start to the end of the period, empty ones included.
  const series: Bucket[] = [];
  const index = new Map<string, Bucket>();
  for (let k = bucketStart(range.from, g); k <= range.to; k = nextBucket(k, g)) {
    const b: Bucket = { key: k, from: k < range.from ? range.from : k, to: "", ordered: 0, collected: 0, orders: 0 };
    const end = addDays(nextBucket(k, g), -1);
    b.to = end > range.to ? range.to : end;
    series.push(b);
    index.set(k, b);
    if (series.length > 400) break;
  }
  for (const o of orders) {
    const b = index.get(bucketStart(o.date, g));
    if (b) {
      b.ordered = round2(b.ordered + o.total);
      b.orders++;
    }
  }
  for (const p of payments) {
    const b = index.get(bucketStart(p.date, g));
    if (b) b.collected = round2(b.collected + p.amount);
  }

  return {
    range,
    ordered,
    orderCount: orders.length,
    averageOrder: orders.length ? round2(ordered / orders.length) : 0,
    collected,
    paymentCount: payments.length,
    periodOrdersPaid,
    periodOrdersOwed,
    recoveryRate: ordered > EPS ? Math.min(100, (periodOrdersPaid / ordered) * 100) : 0,
    activeClients: new Set(orders.map((o) => o.clientId)).size,
    newClients: L.clients.filter((c) => inRange(c.createdAt.slice(0, 10), range.from, range.to)).length,
    byMethod: [...methods.entries()].map(([method, v]) => ({ method, ...v })).sort((a, b) => b.amount - a.amount),
    topClients: [...per.entries()]
      .map(([clientId, v]) => ({ clientId, name: L.clientById.get(clientId)?.name ?? "Client supprimé", ...v }))
      .sort((a, b) => b.ordered - a.ordered || b.collected - a.collected),
    series,
    granularity: g,
  };
}

/** What is owed today, by age of the order. Buckets use calendar months, like "Anciennes créances". */
export function aging(L: Ledger): AgingBucket[] {
  const m1 = addMonths(L.today, -1);
  const m2 = addMonths(L.today, -2);
  const m3 = addMonths(L.today, -3);
  const buckets: AgingBucket[] = [
    { key: "m0", label: "Moins d'un mois", amount: 0, orders: 0 },
    { key: "m1", label: "1 à 2 mois", amount: 0, orders: 0 },
    { key: "m2", label: "2 à 3 mois", amount: 0, orders: 0 },
    { key: "m3", label: "Plus de 3 mois", amount: 0, orders: 0 },
  ];
  for (const o of L.orders) {
    if (o.balance <= EPS) continue;
    const b = o.date >= m1 ? buckets[0] : o.date >= m2 ? buckets[1] : o.date >= m3 ? buckets[2] : buckets[3];
    b.amount = round2(b.amount + o.balance);
    b.orders++;
  }
  return buckets;
}

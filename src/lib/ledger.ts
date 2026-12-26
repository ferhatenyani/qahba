/**
 * All money calculations in one place. Pure functions: the same code runs on the
 * server, in the browser and in the tests (tests/ledger.test.ts).
 *
 * Rules
 * - A payment belongs to an order. It pays that order up to the order's total.
 * - Any money that is not used by its own order (legacy payments without an order,
 *   or an order whose total was lowered after being paid) pays the client's oldest
 *   unpaid orders first. What is still left is the client's advance ("avance").
 * - An order is an "ancienne créance" when something is still owed on it and its
 *   date is more than one month before today.
 */

import { addMonths, daysBetween } from "./dates.ts";

export type RawClient = {
  id: number;
  name: string;
  phone: string | null;
  city: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
};

export type RawOrder = {
  id: number;
  number: string;
  clientId: number;
  date: string;
  total: number;
  notes: string | null;
  createdAt: string;
};

export type RawPayment = {
  id: number;
  clientId: number;
  orderId: number | null;
  date: string;
  amount: number;
  method: string;
  notes: string | null;
  createdAt: string;
};

export type RawData = { clients: RawClient[]; orders: RawOrder[]; payments: RawPayment[] };

export type PayStatus = "payee" | "partielle" | "impayee" | "ancienne";

export type Allocation = { paymentId: number; orderId: number; amount: number };

export type Order = RawOrder & {
  clientName: string;
  paid: number;
  balance: number;
  status: PayStatus;
  /** Owed and older than one month. */
  old: boolean;
  ageDays: number;
  /** Payments applied to this order, oldest first. */
  allocations: (Allocation & { payment: RawPayment })[];
  lastPaymentDate: string | null;
};

export type Client = RawClient & {
  ordered: number;
  paid: number;
  /** ordered − paid. Negative means the client paid in advance. */
  balance: number;
  /** Owed on orders less than a month old. */
  currentDebt: number;
  /** Owed on orders more than a month old. */
  oldDebt: number;
  /** Money paid that no order needs (yet). */
  credit: number;
  orderCount: number;
  openOrders: number;
  lastOrderDate: string | null;
  lastPaymentDate: string | null;
};

export type Payment = RawPayment & {
  clientName: string;
  orderNumber: string | null;
  /** Part of the payment that is not applied to any order. */
  unallocated: number;
};

export type Ledger = {
  today: string;
  /** Orders dated before this day are "anciennes" when not fully paid. */
  oldCutoff: string;
  clients: Client[];
  orders: Order[];
  payments: Payment[];
  clientById: Map<number, Client>;
  orderById: Map<number, Order>;
  totals: {
    ordered: number;
    paid: number;
    debt: number;
    currentDebt: number;
    oldDebt: number;
    credit: number;
    debtors: number;
    openOrders: number;
    oldOrders: number;
  };
};

export const EPS = 0.005;

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const byDateThenId = <T extends { date: string; id: number }>(a: T, b: T) =>
  a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1;

export function oldCutoffFor(today: string) {
  return addMonths(today, -1);
}

export function statusOf(o: { total: number; paid: number; date: string }, oldCutoff: string): PayStatus {
  const balance = round2(o.total - o.paid);
  if (balance <= EPS) return "payee";
  if (o.date < oldCutoff) return "ancienne";
  if (o.paid > EPS) return "partielle";
  return "impayee";
}

export function buildLedger(raw: RawData, today: string): Ledger {
  const oldCutoff = oldCutoffFor(today);
  const clientName = new Map(raw.clients.map((c) => [c.id, c.name]));

  const ordersByClient = new Map<number, RawOrder[]>();
  for (const o of raw.orders) {
    const arr = ordersByClient.get(o.clientId) ?? [];
    arr.push(o);
    ordersByClient.set(o.clientId, arr);
  }
  const paymentsByClient = new Map<number, RawPayment[]>();
  for (const p of raw.payments) {
    const arr = paymentsByClient.get(p.clientId) ?? [];
    arr.push(p);
    paymentsByClient.set(p.clientId, arr);
  }

  const allocations: Allocation[] = [];
  const unallocatedByPayment = new Map<number, number>();
  const creditByClient = new Map<number, number>();

  const clientIds = new Set<number>([...ordersByClient.keys(), ...paymentsByClient.keys()]);
  for (const cid of clientIds) {
    const os = [...(ordersByClient.get(cid) ?? [])].sort(byDateThenId);
    const ps = [...(paymentsByClient.get(cid) ?? [])].sort(byDateThenId);
    const remaining = new Map(os.map((o) => [o.id, round2(Math.max(0, o.total))]));
    const pool: { p: RawPayment; left: number }[] = [];

    // 1. Each payment pays its own order first.
    for (const p of ps) {
      let left = round2(Math.max(0, p.amount));
      const r = p.orderId != null ? remaining.get(p.orderId) : undefined;
      if (r !== undefined && r > EPS && left > EPS) {
        const take = round2(Math.min(r, left));
        allocations.push({ paymentId: p.id, orderId: p.orderId!, amount: take });
        remaining.set(p.orderId!, round2(r - take));
        left = round2(left - take);
      }
      if (left > EPS) pool.push({ p, left });
    }
    // 2. Leftover money pays the oldest unpaid orders.
    for (const entry of pool) {
      for (const o of os) {
        if (entry.left <= EPS) break;
        const r = remaining.get(o.id)!;
        if (r <= EPS) continue;
        const take = round2(Math.min(r, entry.left));
        allocations.push({ paymentId: entry.p.id, orderId: o.id, amount: take });
        remaining.set(o.id, round2(r - take));
        entry.left = round2(entry.left - take);
      }
      if (entry.left > EPS) {
        unallocatedByPayment.set(entry.p.id, entry.left);
        creditByClient.set(cid, round2((creditByClient.get(cid) ?? 0) + entry.left));
      }
    }
  }

  const paymentById = new Map(raw.payments.map((p) => [p.id, p]));
  const allocByOrder = new Map<number, (Allocation & { payment: RawPayment })[]>();
  for (const a of allocations) {
    const arr = allocByOrder.get(a.orderId) ?? [];
    arr.push({ ...a, payment: paymentById.get(a.paymentId)! });
    allocByOrder.set(a.orderId, arr);
  }

  const orders: Order[] = raw.orders.map((o) => {
    const al = (allocByOrder.get(o.id) ?? []).sort((a, b) => byDateThenId(a.payment, b.payment));
    const paid = round2(al.reduce((n, a) => n + a.amount, 0));
    const balance = round2(Math.max(0, o.total) - paid);
    const status = statusOf({ total: Math.max(0, o.total), paid, date: o.date }, oldCutoff);
    return {
      ...o,
      clientName: clientName.get(o.clientId) ?? "Client supprimé",
      paid,
      balance,
      status,
      old: status === "ancienne",
      ageDays: Math.max(0, daysBetween(o.date, today)),
      allocations: al,
      lastPaymentDate: al.length ? al.reduce((m, a) => (a.payment.date > m ? a.payment.date : m), al[0].payment.date) : null,
    };
  });
  // Newest first for display.
  orders.sort((a, b) => -byDateThenId(a, b));
  const orderById = new Map(orders.map((o) => [o.id, o]));

  const payments: Payment[] = raw.payments
    .map((p) => ({
      ...p,
      clientName: clientName.get(p.clientId) ?? "Client supprimé",
      orderNumber: p.orderId != null ? (orderById.get(p.orderId)?.number ?? null) : null,
      unallocated: unallocatedByPayment.get(p.id) ?? 0,
    }))
    .sort((a, b) => -byDateThenId(a, b));

  const clients: Client[] = raw.clients
    .map((c) => {
      const os = orders.filter((o) => o.clientId === c.id);
      const ps = paymentsByClient.get(c.id) ?? [];
      const ordered = round2(os.reduce((n, o) => n + Math.max(0, o.total), 0));
      const paid = round2(ps.reduce((n, p) => n + Math.max(0, p.amount), 0));
      return {
        ...c,
        ordered,
        paid,
        balance: round2(ordered - paid),
        currentDebt: round2(os.filter((o) => !o.old).reduce((n, o) => n + o.balance, 0)),
        oldDebt: round2(os.filter((o) => o.old).reduce((n, o) => n + o.balance, 0)),
        credit: creditByClient.get(c.id) ?? 0,
        orderCount: os.length,
        openOrders: os.filter((o) => o.balance > EPS).length,
        lastOrderDate: os.length ? os[0].date : null,
        lastPaymentDate: ps.length ? ps.reduce((m, p) => (p.date > m ? p.date : m), ps[0].date) : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
  const clientById = new Map(clients.map((c) => [c.id, c]));

  const sum = (xs: number[]) => round2(xs.reduce((n, x) => n + x, 0));
  const currentDebt = sum(orders.filter((o) => !o.old).map((o) => o.balance));
  const oldDebt = sum(orders.filter((o) => o.old).map((o) => o.balance));

  return {
    today,
    oldCutoff,
    clients,
    orders,
    payments,
    clientById,
    orderById,
    totals: {
      ordered: sum(orders.map((o) => Math.max(0, o.total))),
      paid: sum(payments.map((p) => Math.max(0, p.amount))),
      debt: round2(currentDebt + oldDebt),
      currentDebt,
      oldDebt,
      credit: sum([...creditByClient.values()]),
      debtors: clients.filter((c) => c.currentDebt + c.oldDebt > EPS).length,
      openOrders: orders.filter((o) => o.balance > EPS && !o.old).length,
      oldOrders: orders.filter((o) => o.old).length,
    },
  };
}

/**
 * How a client-level payment would be split over that client's unpaid orders,
 * oldest first. Used both to preview the split and to save it.
 */
export function splitPayment(orders: Pick<Order, "id" | "date" | "balance">[], amount: number) {
  const open = orders.filter((o) => o.balance > EPS).sort(byDateThenId);
  let left = round2(amount);
  const parts: { orderId: number; amount: number; settles: boolean }[] = [];
  for (const o of open) {
    if (left <= EPS) break;
    const take = round2(Math.min(o.balance, left));
    parts.push({ orderId: o.id, amount: take, settles: take >= o.balance - EPS });
    left = round2(left - take);
  }
  return { parts, left: Math.max(0, left) };
}

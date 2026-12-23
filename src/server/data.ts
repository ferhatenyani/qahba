import "server-only";
import { cache } from "react";
import { asc, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { addDays, daysBetween, round2, todayISO } from "@/lib/format";
import type {
  AppSettings,
  ClientRow,
  Company,
  CreditRow,
  ExpenseRow,
  FieldDef,
  OrderRow,
  PayState,
  PaymentRow,
  ProductRow,
  VisitRow,
} from "@/lib/types";

const iso = (v: Date | string) => (typeof v === "string" ? v : v.toISOString());

/* ---------- settings ---------- */

const DEFAULT_COMPANY: Company = { name: "", owner: "", phone: "", email: "", address: "", rc: "", nif: "" };

export const getRawSettings = cache(async () => {
  const db = await getDb();
  const rows = await db.select().from(s.settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    company: { ...DEFAULT_COMPANY, ...((map.get("company") as Partial<Company>) ?? {}) },
    defaultTermsDays: Number(map.get("defaultTermsDays") ?? 30),
    defaultCommission: Number(map.get("defaultCommission") ?? 0),
    autoLockMinutes: Number(map.get("autoLockMinutes") ?? 0),
    pinHash: (map.get("pinHash") as string | undefined) ?? null,
  };
});

export async function getSettings(): Promise<AppSettings> {
  const r = await getRawSettings();
  return {
    company: r.company,
    defaultTermsDays: r.defaultTermsDays,
    defaultCommission: r.defaultCommission,
    autoLockMinutes: r.autoLockMinutes,
    hasPin: !!r.pinHash,
  };
}

/* ---------- ledger: everything computed in one pass ---------- */

export const getLedger = cache(async () => {
  const db = await getDb();
  const [clients, orders, items, payments, credits, products, movements, visits, settings, clientPrices] =
    await Promise.all([
      db.select().from(s.clients).where(isNull(s.clients.deletedAt)).orderBy(asc(s.clients.name)),
      db.select().from(s.orders).where(isNull(s.orders.deletedAt)).orderBy(desc(s.orders.date), desc(s.orders.id)),
      db.select().from(s.orderItems),
      db.select().from(s.payments).where(isNull(s.payments.deletedAt)).orderBy(desc(s.payments.date), desc(s.payments.id)),
      db.select().from(s.creditNotes).where(isNull(s.creditNotes.deletedAt)).orderBy(desc(s.creditNotes.date)),
      db.select().from(s.products).where(isNull(s.products.deletedAt)).orderBy(asc(s.products.name)),
      db.select().from(s.stockMovements),
      db.select().from(s.visits).where(isNull(s.visits.deletedAt)).orderBy(asc(s.visits.date)),
      getRawSettings(),
      db.select().from(s.clientPrices),
    ]);

  const today = todayISO();
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const liveOrderIds = new Set(orders.map((o) => o.id));

  const itemsByOrder = new Map<number, typeof items>();
  for (const it of items) {
    if (!liveOrderIds.has(it.orderId)) continue;
    const arr = itemsByOrder.get(it.orderId) ?? [];
    arr.push(it);
    itemsByOrder.set(it.orderId, arr);
  }

  // Per-order allocation: direct payments/credits first, then FIFO of unallocated money.
  const orderPaid = new Map<number, number>();
  const orderCredited = new Map<number, number>();
  const pool = new Map<number, number>(); // clientId -> unallocated money
  const countedPayment = (p: (typeof payments)[number]) => p.status !== "rejete";

  for (const p of payments) {
    if (!countedPayment(p)) continue;
    const o = p.orderId ? orderById.get(p.orderId) : undefined;
    if (o && o.status !== "annulee" && o.clientId === p.clientId) {
      orderPaid.set(o.id, (orderPaid.get(o.id) ?? 0) + p.amount);
    } else {
      pool.set(p.clientId, (pool.get(p.clientId) ?? 0) + p.amount);
    }
  }
  for (const c of credits) {
    const o = c.orderId ? orderById.get(c.orderId) : undefined;
    if (o && o.status !== "annulee" && o.clientId === c.clientId) {
      orderCredited.set(o.id, (orderCredited.get(o.id) ?? 0) + c.amount);
    } else {
      pool.set(c.clientId, (pool.get(c.clientId) ?? 0) + c.amount);
    }
  }

  // FIFO: oldest orders first
  const ordersAsc = [...orders].sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
  const extraPaid = new Map<number, number>();
  for (const o of ordersAsc) {
    if (o.status === "annulee") continue;
    const remaining = o.total - (orderPaid.get(o.id) ?? 0) - (orderCredited.get(o.id) ?? 0);
    if (remaining <= 0.005) continue;
    const avail = pool.get(o.clientId) ?? 0;
    if (avail <= 0.005) continue;
    const take = Math.min(avail, remaining);
    extraPaid.set(o.id, take);
    pool.set(o.clientId, avail - take);
  }

  const commissionRateOf = (productId: number | null) => {
    const p = productId ? productById.get(productId) : undefined;
    return p?.commissionRate ?? settings.defaultCommission;
  };

  const orderRows: OrderRow[] = orders.map((o) => {
    const c = clientById.get(o.clientId);
    const its = itemsByOrder.get(o.id) ?? [];
    const paid = round2((orderPaid.get(o.id) ?? 0) + (extraPaid.get(o.id) ?? 0));
    const credited = round2(orderCredited.get(o.id) ?? 0);
    const cancelled = o.status === "annulee";
    const balance = cancelled ? 0 : round2(o.total - paid - credited);
    const due = o.dueDate ?? o.date;
    const overdueDays = !cancelled && balance > 0.005 ? Math.max(0, daysBetween(due, today)) : 0;
    let payState: PayState;
    if (cancelled) payState = "annulee";
    else if (balance <= 0.005) payState = "payee";
    else if (overdueDays > 0 && o.dueDate) payState = "en_retard";
    else if (paid + credited > 0.005) payState = "partielle";
    else payState = "impayee";
    const factor = 1 - (o.discountPct ?? 0) / 100;
    const commission = cancelled
      ? 0
      : round2(its.reduce((sum, it) => sum + it.lineTotal * factor * (commissionRateOf(it.productId) / 100), 0));
    return {
      id: o.id,
      number: o.number,
      clientId: o.clientId,
      clientName: c?.name ?? "Client supprimé",
      clientCity: c?.city ?? null,
      date: o.date,
      dueDate: o.dueDate,
      status: o.status,
      deliveryNumber: o.deliveryNumber,
      deliveredAt: o.deliveredAt,
      discountPct: o.discountPct,
      total: o.total,
      notes: o.notes,
      custom: o.custom,
      paid,
      credited,
      balance,
      payState,
      overdueDays: o.dueDate ? overdueDays : 0,
      itemCount: its.length,
      units: its.reduce((n, it) => n + it.units, 0),
      commission,
    };
  });

  // Clients
  const visitsByClient = new Map<number, typeof visits>();
  for (const v of visits) {
    const arr = visitsByClient.get(v.clientId) ?? [];
    arr.push(v);
    visitsByClient.set(v.clientId, arr);
  }
  const pendingByClient = new Map<number, number>();
  for (const p of payments) {
    if (p.status === "en_attente") pendingByClient.set(p.clientId, (pendingByClient.get(p.clientId) ?? 0) + p.amount);
  }

  const clientRows: ClientRow[] = clients.map((c) => {
    const os = orderRows.filter((o) => o.clientId === c.id && o.status !== "annulee");
    const ordered = round2(os.reduce((n, o) => n + o.total, 0));
    const paid = round2(payments.filter((p) => p.clientId === c.id && countedPayment(p)).reduce((n, p) => n + p.amount, 0));
    const credited = round2(credits.filter((x) => x.clientId === c.id).reduce((n, x) => n + x.amount, 0));
    const balance = round2(ordered - paid - credited);
    const overdueOrders = os.filter((o) => o.overdueDays > 0);
    const vs = visitsByClient.get(c.id) ?? [];
    const done = vs.filter((v) => v.status === "faite").map((v) => v.date);
    const planned = vs.filter((v) => v.status === "prevue" && v.date >= today).map((v) => v.date);
    return {
      id: c.id,
      name: c.name,
      chain: c.chain,
      city: c.city,
      wilaya: c.wilaya,
      address: c.address,
      mapsUrl: c.mapsUrl,
      phone: c.phone,
      email: c.email,
      tags: c.tags ?? [],
      creditLimit: c.creditLimit,
      paymentTermsDays: c.paymentTermsDays,
      discountPct: c.discountPct,
      notes: c.notes,
      custom: c.custom,
      createdAt: iso(c.createdAt),
      ordered,
      paid,
      credited,
      balance,
      overdue: round2(overdueOrders.reduce((n, o) => n + o.balance, 0)),
      pendingCheques: round2(pendingByClient.get(c.id) ?? 0),
      orderCount: os.length,
      lastOrderDate: os.length ? os.reduce((m, o) => (o.date > m ? o.date : m), os[0].date) : null,
      lastVisitDate: done.length ? done.sort().at(-1)! : null,
      nextVisitDate: planned.length ? planned.sort()[0] : null,
      maxOverdueDays: overdueOrders.reduce((m, o) => Math.max(m, o.overdueDays), 0),
      overLimit: c.creditLimit != null && c.creditLimit > 0 && balance > c.creditLimit,
    };
  });
  const clientRowById = new Map(clientRows.map((c) => [c.id, c]));

  // Products & stock
  const since30 = addDays(today, -30);
  const productRows: ProductRow[] = products.map((p) => {
    let stock = movements.filter((m) => m.productId === p.id).reduce((n, m) => n + m.units, 0);
    let soldUnits30 = 0;
    let sales30 = 0;
    for (const o of orders) {
      if (o.status === "annulee") continue;
      for (const it of itemsByOrder.get(o.id) ?? []) {
        if (it.productId !== p.id) continue;
        stock -= it.units;
        if (o.date >= since30) {
          soldUnits30 += it.units;
          sales30 += it.lineTotal;
        }
      }
    }
    for (const c of credits) {
      if (!c.restock) continue;
      for (const l of c.lines) if (l.productId === p.id) stock += l.units;
    }
    return {
      id: p.id,
      ref: p.ref,
      name: p.name,
      category: p.category,
      unitLabel: p.unitLabel,
      unitsPerCarton: p.unitsPerCarton,
      unitPrice: p.unitPrice,
      cartonPrice: round2(p.unitPrice * p.unitsPerCarton),
      costPrice: p.costPrice,
      commissionRate: p.commissionRate,
      lowStockUnits: p.lowStockUnits,
      active: p.active,
      custom: p.custom,
      stock,
      low: p.active && p.lowStockUnits > 0 && stock <= p.lowStockUnits,
      soldUnits30,
      sales30: round2(sales30),
    };
  });

  const orderNumberById = new Map(orders.map((o) => [o.id, o.number]));
  const paymentRows: PaymentRow[] = payments.map((p) => ({
    id: p.id,
    clientId: p.clientId,
    clientName: clientById.get(p.clientId)?.name ?? "Client supprimé",
    orderId: p.orderId,
    orderNumber: p.orderId ? (orderNumberById.get(p.orderId) ?? null) : null,
    date: p.date,
    amount: p.amount,
    method: p.method,
    status: p.status,
    reference: p.reference,
    bank: p.bank,
    dueDate: p.dueDate,
    notes: p.notes,
    custom: p.custom,
  }));

  const creditRows: CreditRow[] = credits.map((c) => ({
    id: c.id,
    number: c.number,
    clientId: c.clientId,
    clientName: clientById.get(c.clientId)?.name ?? "Client supprimé",
    orderId: c.orderId,
    orderNumber: c.orderId ? (orderNumberById.get(c.orderId) ?? null) : null,
    date: c.date,
    reason: c.reason,
    lines: c.lines,
    restock: c.restock,
    amount: c.amount,
  }));

  const visitRows: VisitRow[] = visits.map((v) => {
    const c = clientRowById.get(v.clientId);
    return {
      id: v.id,
      clientId: v.clientId,
      clientName: c?.name ?? "Client supprimé",
      clientCity: c?.city ?? null,
      clientWilaya: c?.wilaya ?? null,
      clientBalance: c?.balance ?? 0,
      date: v.date,
      status: v.status,
      notes: v.notes,
    };
  });

  return {
    today,
    clients: clientRows,
    orders: orderRows,
    items,
    itemsByOrder,
    payments: paymentRows,
    credits: creditRows,
    products: productRows,
    visits: visitRows,
    clientPrices,
    settings,
  };
});

export type Ledger = Awaited<ReturnType<typeof getLedger>>;

/* ---------- other lists ---------- */

export const getExpenses = cache(async (): Promise<ExpenseRow[]> => {
  const db = await getDb();
  const [rows, atts] = await Promise.all([
    db.select().from(s.expenses).where(isNull(s.expenses.deletedAt)).orderBy(desc(s.expenses.date), desc(s.expenses.id)),
    db.select({ entityId: s.attachments.entityId }).from(s.attachments).where(eq(s.attachments.entity, "expense")),
  ]);
  const count = new Map<number, number>();
  for (const a of atts) count.set(a.entityId, (count.get(a.entityId) ?? 0) + 1);
  return rows.map((e) => ({
    id: e.id,
    date: e.date,
    category: e.category,
    amount: e.amount,
    description: e.description,
    custom: e.custom,
    attachments: count.get(e.id) ?? 0,
  }));
});

export const getFieldDefs = cache(async (): Promise<FieldDef[]> => {
  const db = await getDb();
  const rows = await db.select().from(s.fieldDefinitions).orderBy(asc(s.fieldDefinitions.position), asc(s.fieldDefinitions.id));
  return rows;
});

export async function fieldsFor(entity: string) {
  return (await getFieldDefs()).filter((f) => f.entity === entity);
}

export const getTargets = cache(async () => {
  const db = await getDb();
  return db.select().from(s.targets);
});

/* ---------- alerts (badge + dashboard) ---------- */

export async function getAlerts() {
  const L = await getLedger();
  const horizon = addDays(L.today, 7);
  const overdueOrders = L.orders.filter((o) => o.payState === "en_retard");
  const dueSoonOrders = L.orders.filter(
    (o) => o.balance > 0.005 && o.dueDate && o.dueDate >= L.today && o.dueDate <= horizon && o.status !== "annulee",
  );
  const cheques = L.payments.filter((p) => p.status === "en_attente" && p.dueDate && p.dueDate <= horizon);
  const lowStock = L.products.filter((p) => p.low);
  const visitsToday = L.visits.filter((v) => v.date === L.today && v.status === "prevue");
  return {
    overdueOrders,
    dueSoonOrders,
    cheques,
    lowStock,
    visitsToday,
    count: overdueOrders.length + dueSoonOrders.length + cheques.length + lowStock.length,
  };
}

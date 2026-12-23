"use server";

import { and, desc, eq, inArray, isNull, isNotNull, sql } from "drizzle-orm";
import { schema as s } from "@/db";
import type { OrderStatus, PaymentMethod, PaymentStatus, VisitStatus, CreditLine, FieldType } from "@/db/schema";
import { money, round2, todayISO, addDays } from "@/lib/format";
import { labelOf, ORDER_STATUS, PAYMENT_METHODS, PAYMENT_STATUS } from "@/lib/labels";
import type { Custom } from "@/lib/types";
import { clean, ctx, fail, log, nextNumber, numOrNull, refresh, type Result } from "./helpers";
import { getLedger, getFieldDefs, getRawSettings, getSettings, getExpenses, getTargets } from "./data";

/* =====================================================================
   Lookups for forms, comboboxes and the command palette
   ===================================================================== */

export async function getLookups() {
  await ctx();
  const [L, fields, settings] = await Promise.all([getLedger(), getFieldDefs(), getSettings()]);
  const tags = [...new Set(L.clients.flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b, "fr"));
  const categories = [...new Set(L.products.map((p) => p.category).filter(Boolean) as string[])].sort();
  const cities = [...new Set(L.clients.map((c) => c.city).filter(Boolean) as string[])].sort();
  return {
    today: L.today,
    settings,
    fields,
    tags,
    categories,
    cities,
    clients: L.clients.map((c) => ({
      id: c.id,
      name: c.name,
      city: c.city,
      wilaya: c.wilaya,
      phone: c.phone,
      balance: c.balance,
      discountPct: c.discountPct,
      paymentTermsDays: c.paymentTermsDays,
      creditLimit: c.creditLimit,
    })),
    products: L.products
      .filter((p) => p.active)
      .map((p) => ({
        id: p.id,
        name: p.name,
        ref: p.ref,
        unitLabel: p.unitLabel,
        unitsPerCarton: p.unitsPerCarton,
        unitPrice: p.unitPrice,
        stock: p.stock,
      })),
    clientPrices: L.clientPrices.map((p) => ({ clientId: p.clientId, productId: p.productId, unitPrice: p.unitPrice })),
    orders: L.orders.map((o) => ({
      id: o.id,
      number: o.number,
      clientId: o.clientId,
      clientName: o.clientName,
      date: o.date,
      total: o.total,
      balance: o.balance,
      status: o.status,
    })),
  };
}
export type Lookups = Awaited<ReturnType<typeof getLookups>>;

/* =====================================================================
   Details (drawers)
   ===================================================================== */

export async function getClientDetail(id: number) {
  const db = await ctx();
  const L = await getLedger();
  const client = L.clients.find((c) => c.id === id);
  if (!client) return null;
  const [contacts, act] = await Promise.all([
    db.select().from(s.contacts).where(eq(s.contacts.clientId, id)).orderBy(desc(s.contacts.isPrimary), s.contacts.name),
    db.select().from(s.activity).where(eq(s.activity.clientId, id)).orderBy(desc(s.activity.createdAt)).limit(80),
  ]);
  const productName = new Map(L.products.map((p) => [p.id, p]));
  return {
    client,
    contacts,
    orders: L.orders.filter((o) => o.clientId === id),
    payments: L.payments.filter((p) => p.clientId === id),
    credits: L.credits.filter((c) => c.clientId === id),
    visits: L.visits.filter((v) => v.clientId === id).reverse(),
    prices: L.clientPrices
      .filter((p) => p.clientId === id)
      .map((p) => {
        const prod = productName.get(p.productId);
        return {
          productId: p.productId,
          name: prod?.name ?? "Produit supprimé",
          ref: prod?.ref ?? null,
          basePrice: prod?.unitPrice ?? 0,
          unitPrice: p.unitPrice,
        };
      }),
    activity: act.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
}
export type ClientDetail = NonNullable<Awaited<ReturnType<typeof getClientDetail>>>;

export async function getOrderDetail(id: number) {
  const db = await ctx();
  const L = await getLedger();
  const order = L.orders.find((o) => o.id === id);
  if (!order) return null;
  const [items, atts, act] = await Promise.all([
    db.select().from(s.orderItems).where(eq(s.orderItems.orderId, id)).orderBy(s.orderItems.id),
    db.select().from(s.attachments).where(and(eq(s.attachments.entity, "order"), eq(s.attachments.entityId, id))),
    db
      .select()
      .from(s.activity)
      .where(and(eq(s.activity.entity, "order"), eq(s.activity.entityId, id)))
      .orderBy(desc(s.activity.createdAt))
      .limit(40),
  ]);
  return {
    order,
    client: L.clients.find((c) => c.id === order.clientId) ?? null,
    items,
    payments: L.payments.filter((p) => p.orderId === id),
    credits: L.credits.filter((c) => c.orderId === id),
    attachments: atts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    activity: act.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
}
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

export async function getProductDetail(id: number) {
  const db = await ctx();
  const L = await getLedger();
  const product = L.products.find((p) => p.id === id);
  if (!product) return null;
  const movements = await db
    .select()
    .from(s.stockMovements)
    .where(eq(s.stockMovements.productId, id))
    .orderBy(desc(s.stockMovements.date), desc(s.stockMovements.id));
  const orderById = new Map(L.orders.map((o) => [o.id, o]));
  const sales = L.items
    .filter((it) => it.productId === id && orderById.has(it.orderId))
    .map((it) => {
      const o = orderById.get(it.orderId)!;
      return {
        orderId: o.id,
        number: o.number,
        clientName: o.clientName,
        date: o.date,
        units: it.units,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
        cancelled: o.status === "annulee",
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 100);
  const clientName = new Map(L.clients.map((c) => [c.id, c.name]));
  return {
    product,
    movements: movements.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    sales,
    prices: L.clientPrices
      .filter((p) => p.productId === id)
      .map((p) => ({ clientId: p.clientId, clientName: clientName.get(p.clientId) ?? "—", unitPrice: p.unitPrice })),
  };
}
export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductDetail>>>;

export async function getRecord(kind: "payment" | "credit" | "expense" | "visit", id: number) {
  const db = await ctx();
  const L = await getLedger();
  if (kind === "payment") return L.payments.find((p) => p.id === id) ?? null;
  if (kind === "credit") return L.credits.find((c) => c.id === id) ?? null;
  if (kind === "visit") return L.visits.find((v) => v.id === id) ?? null;
  const e = (await getExpenses()).find((x) => x.id === id);
  if (!e) return null;
  const atts = await db
    .select()
    .from(s.attachments)
    .where(and(eq(s.attachments.entity, "expense"), eq(s.attachments.entityId, id)));
  return { ...e, files: atts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })) };
}

/** Pre-fill a new order with a client's last order lines. */
export async function getLastOrderLines(clientId: number) {
  const db = await ctx();
  const [last] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.clientId, clientId), isNull(s.orders.deletedAt), sql`${s.orders.status} <> 'annulee'`))
    .orderBy(desc(s.orders.date), desc(s.orders.id))
    .limit(1);
  if (!last) return null;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, last.id)).orderBy(s.orderItems.id);
  return { number: last.number, date: last.date, discountPct: last.discountPct, items };
}

/* =====================================================================
   Clients
   ===================================================================== */

export type ClientInput = {
  id?: number;
  name: string;
  chain?: string | null;
  city?: string | null;
  wilaya?: string | null;
  address?: string | null;
  mapsUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  tags?: string[];
  creditLimit?: number | string | null;
  paymentTermsDays?: number | string | null;
  discountPct?: number | string | null;
  notes?: string | null;
  custom?: Custom;
};

export async function saveClient(input: ClientInput): Promise<Result<{ id: number }>> {
  const db = await ctx();
  const name = clean(input.name);
  if (!name) return fail("Le nom du client est obligatoire.");
  const values = {
    name,
    chain: clean(input.chain),
    city: clean(input.city),
    wilaya: clean(input.wilaya),
    address: clean(input.address),
    mapsUrl: clean(input.mapsUrl),
    phone: clean(input.phone),
    email: clean(input.email),
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
    creditLimit: numOrNull(input.creditLimit),
    paymentTermsDays: numOrNull(input.paymentTermsDays),
    discountPct: numOrNull(input.discountPct) ?? 0,
    notes: clean(input.notes),
    ...(input.custom ? { custom: input.custom } : {}),
    updatedAt: new Date(),
  };
  let id = input.id;
  if (id) {
    await db.update(s.clients).set(values).where(eq(s.clients.id, id));
    await log("client", id, id, "update", `Fiche client modifiée`);
  } else {
    const [row] = await db.insert(s.clients).values(values).returning({ id: s.clients.id });
    id = row.id;
    await log("client", id, id, "create", `Client créé`);
  }
  refresh();
  return { ok: true, data: { id }, message: input.id ? "Client enregistré" : "Client ajouté" };
}

export async function addTag(clientIds: number[], tag: string): Promise<Result> {
  const db = await ctx();
  const t = tag.trim();
  if (!t || !clientIds.length) return fail("Étiquette vide.");
  const rows = await db.select({ id: s.clients.id, tags: s.clients.tags }).from(s.clients).where(inArray(s.clients.id, clientIds));
  for (const r of rows) {
    if (r.tags.includes(t)) continue;
    await db.update(s.clients).set({ tags: [...r.tags, t] }).where(eq(s.clients.id, r.id));
  }
  refresh();
  return { ok: true, message: `Étiquette « ${t} » ajoutée à ${clientIds.length} client(s)` };
}

export async function removeTag(clientIds: number[], tag: string): Promise<Result> {
  const db = await ctx();
  const rows = await db.select({ id: s.clients.id, tags: s.clients.tags }).from(s.clients).where(inArray(s.clients.id, clientIds));
  for (const r of rows) {
    await db.update(s.clients).set({ tags: r.tags.filter((x) => x !== tag) }).where(eq(s.clients.id, r.id));
  }
  refresh();
  return { ok: true, message: `Étiquette « ${tag} » retirée` };
}

export async function saveContact(input: {
  id?: number;
  clientId: number;
  name: string;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
  isPrimary?: boolean;
}): Promise<Result> {
  const db = await ctx();
  const name = clean(input.name);
  if (!name) return fail("Le nom du contact est obligatoire.");
  const values = {
    clientId: input.clientId,
    name,
    role: clean(input.role),
    phone: clean(input.phone),
    email: clean(input.email),
    isPrimary: !!input.isPrimary,
  };
  if (values.isPrimary) await db.update(s.contacts).set({ isPrimary: false }).where(eq(s.contacts.clientId, input.clientId));
  if (input.id) await db.update(s.contacts).set(values).where(eq(s.contacts.id, input.id));
  else await db.insert(s.contacts).values(values);
  await log("client", input.clientId, input.clientId, "contact", `Contact ${input.id ? "modifié" : "ajouté"} : ${name}`);
  refresh();
  return { ok: true, message: "Contact enregistré" };
}

export async function deleteContact(id: number): Promise<Result> {
  const db = await ctx();
  await db.delete(s.contacts).where(eq(s.contacts.id, id));
  refresh();
  return { ok: true, message: "Contact supprimé" };
}

export async function setClientPrice(clientId: number, productId: number, unitPrice: number | null): Promise<Result> {
  const db = await ctx();
  if (unitPrice == null) {
    await db.delete(s.clientPrices).where(and(eq(s.clientPrices.clientId, clientId), eq(s.clientPrices.productId, productId)));
  } else {
    await db
      .insert(s.clientPrices)
      .values({ clientId, productId, unitPrice })
      .onConflictDoUpdate({ target: [s.clientPrices.clientId, s.clientPrices.productId], set: { unitPrice } });
  }
  await log("client", clientId, clientId, "price", unitPrice == null ? "Prix spécial retiré" : `Prix spécial : ${money(unitPrice)}`);
  refresh();
  return { ok: true, message: unitPrice == null ? "Prix spécial retiré" : "Prix spécial enregistré" };
}

/* =====================================================================
   Products & stock
   ===================================================================== */

export type ProductInput = {
  id?: number;
  ref?: string | null;
  name: string;
  category?: string | null;
  unitLabel?: string | null;
  unitsPerCarton?: number | string | null;
  unitPrice?: number | string | null;
  costPrice?: number | string | null;
  commissionRate?: number | string | null;
  lowStockUnits?: number | string | null;
  active?: boolean;
  initialStock?: number | string | null;
  custom?: Custom;
};

export async function saveProduct(input: ProductInput): Promise<Result<{ id: number }>> {
  const db = await ctx();
  const name = clean(input.name);
  if (!name) return fail("Le nom du produit est obligatoire.");
  const values = {
    ref: clean(input.ref),
    name,
    category: clean(input.category),
    unitLabel: clean(input.unitLabel),
    unitsPerCarton: Math.max(1, Math.round(numOrNull(input.unitsPerCarton) ?? 1)),
    unitPrice: numOrNull(input.unitPrice) ?? 0,
    costPrice: numOrNull(input.costPrice),
    commissionRate: numOrNull(input.commissionRate),
    lowStockUnits: Math.max(0, Math.round(numOrNull(input.lowStockUnits) ?? 0)),
    active: input.active ?? true,
    ...(input.custom ? { custom: input.custom } : {}),
    updatedAt: new Date(),
  };
  let id = input.id;
  if (id) {
    await db.update(s.products).set(values).where(eq(s.products.id, id));
    await log("product", id, null, "update", `Produit modifié : ${name}`);
  } else {
    const [row] = await db.insert(s.products).values(values).returning({ id: s.products.id });
    id = row.id;
    const init = Math.round(numOrNull(input.initialStock) ?? 0);
    if (init) await db.insert(s.stockMovements).values({ productId: id, date: todayISO(), units: init, note: "Stock initial" });
    await log("product", id, null, "create", `Produit créé : ${name}`);
  }
  refresh();
  return { ok: true, data: { id }, message: input.id ? "Produit enregistré" : "Produit ajouté" };
}

export async function addStockMovement(input: { productId: number; date: string; units: number; note?: string | null }): Promise<Result> {
  const db = await ctx();
  const units = Math.round(Number(input.units));
  if (!units) return fail("Indiquez une quantité différente de zéro.");
  await db.insert(s.stockMovements).values({
    productId: input.productId,
    date: input.date || todayISO(),
    units,
    note: clean(input.note),
  });
  await log("product", input.productId, null, "stock", `${units > 0 ? "Entrée" : "Sortie"} de stock : ${units} u`);
  refresh();
  return { ok: true, message: units > 0 ? "Entrée de stock enregistrée" : "Sortie de stock enregistrée" };
}

export async function deleteStockMovement(id: number): Promise<Result> {
  const db = await ctx();
  await db.delete(s.stockMovements).where(eq(s.stockMovements.id, id));
  refresh();
  return { ok: true, message: "Mouvement supprimé" };
}

export async function setProductsActive(ids: number[], active: boolean): Promise<Result> {
  const db = await ctx();
  await db.update(s.products).set({ active }).where(inArray(s.products.id, ids));
  refresh();
  return { ok: true, message: active ? "Produits réactivés" : "Produits désactivés" };
}

/* =====================================================================
   Orders
   ===================================================================== */

export type OrderLineInput = {
  productId: number | null;
  productName: string;
  unitsPerCarton: number;
  units: number;
  unitPrice: number;
  discountPct: number;
};

export type OrderInput = {
  id?: number;
  clientId: number;
  date: string;
  dueDate: string | null;
  status: OrderStatus;
  deliveryNumber?: string | null;
  deliveredAt?: string | null;
  discountPct: number;
  notes?: string | null;
  custom?: Custom;
  items: OrderLineInput[];
};

function lineTotal(l: OrderLineInput) {
  return round2(l.units * l.unitPrice * (1 - (l.discountPct || 0) / 100));
}

export async function saveOrder(input: OrderInput): Promise<Result<{ id: number; number: string }>> {
  const db = await ctx();
  if (!input.clientId) return fail("Choisissez un client.");
  const lines = input.items.filter((l) => l.units > 0 && clean(l.productName));
  if (!lines.length) return fail("Ajoutez au moins un produit avec une quantité.");
  const subtotal = lines.reduce((n, l) => n + lineTotal(l), 0);
  const total = round2(subtotal * (1 - (input.discountPct || 0) / 100));
  let deliveryNumber = clean(input.deliveryNumber);
  let deliveredAt = input.deliveredAt || null;
  if ((input.status === "livree" || input.status === "partielle") && !deliveryNumber) deliveryNumber = await nextNumber("BL");
  if (input.status === "livree" && !deliveredAt) deliveredAt = todayISO();

  const values = {
    clientId: input.clientId,
    date: input.date || todayISO(),
    dueDate: input.dueDate || null,
    status: input.status,
    deliveryNumber,
    deliveredAt,
    discountPct: input.discountPct || 0,
    total,
    notes: clean(input.notes),
    ...(input.custom ? { custom: input.custom } : {}),
    updatedAt: new Date(),
  };

  let id = input.id;
  let number: string;
  if (id) {
    const [prev] = await db.select().from(s.orders).where(eq(s.orders.id, id));
    if (!prev) return fail("Commande introuvable.");
    number = prev.number;
    await db.update(s.orders).set(values).where(eq(s.orders.id, id));
    await db.delete(s.orderItems).where(eq(s.orderItems.orderId, id));
    const changes: string[] = [];
    if (prev.total !== total) changes.push(`total ${money(prev.total)} → ${money(total)}`);
    if (prev.status !== input.status) changes.push(`statut : ${labelOf(ORDER_STATUS, input.status)}`);
    await log("order", id, input.clientId, "update", `Commande ${number} modifiée${changes.length ? ` (${changes.join(", ")})` : ""}`);
  } else {
    number = await nextNumber("CMD", Number(values.date.slice(0, 4)));
    const [row] = await db.insert(s.orders).values({ ...values, number }).returning({ id: s.orders.id });
    id = row.id;
    await log("order", id, input.clientId, "create", `Commande ${number} créée : ${money(total)}`);
  }
  await db.insert(s.orderItems).values(
    lines.map((l) => ({
      orderId: id!,
      productId: l.productId,
      productName: l.productName.trim(),
      unitsPerCarton: Math.max(1, l.unitsPerCarton || 1),
      units: Math.round(l.units),
      unitPrice: l.unitPrice,
      discountPct: l.discountPct || 0,
      lineTotal: lineTotal(l),
    })),
  );
  refresh();
  return { ok: true, data: { id, number }, message: input.id ? `Commande ${number} enregistrée` : `Commande ${number} créée` };
}

export async function setOrderStatus(ids: number[], status: OrderStatus): Promise<Result> {
  const db = await ctx();
  const rows = await db.select().from(s.orders).where(inArray(s.orders.id, ids));
  for (const o of rows) {
    const patch: Partial<typeof s.orders.$inferInsert> = { status, updatedAt: new Date() };
    if ((status === "livree" || status === "partielle") && !o.deliveryNumber) patch.deliveryNumber = await nextNumber("BL");
    if (status === "livree" && !o.deliveredAt) patch.deliveredAt = todayISO();
    await db.update(s.orders).set(patch).where(eq(s.orders.id, o.id));
    await log("order", o.id, o.clientId, "status", `Commande ${o.number} : ${labelOf(ORDER_STATUS, status)}`);
  }
  refresh();
  return { ok: true, message: `${rows.length} commande(s) : ${labelOf(ORDER_STATUS, status).toLowerCase()}` };
}

/* =====================================================================
   Payments (versements, chèques, traites)
   ===================================================================== */

export type PaymentInput = {
  id?: number;
  clientId: number;
  orderId?: number | null;
  date: string;
  amount: number | string;
  method: PaymentMethod;
  status?: PaymentStatus;
  reference?: string | null;
  bank?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  custom?: Custom;
};

export async function savePayment(input: PaymentInput): Promise<Result<{ id: number }>> {
  const db = await ctx();
  if (!input.clientId) return fail("Choisissez un client.");
  const amount = numOrNull(input.amount);
  if (!amount || amount <= 0) return fail("Le montant doit être supérieur à zéro.");
  const deferred = input.method === "cheque" || input.method === "traite";
  const values = {
    clientId: input.clientId,
    orderId: input.orderId || null,
    date: input.date || todayISO(),
    amount,
    method: input.method,
    status: input.status ?? (deferred ? "en_attente" : "encaisse"),
    reference: clean(input.reference),
    bank: clean(input.bank),
    dueDate: deferred ? input.dueDate || null : null,
    notes: clean(input.notes),
    ...(input.custom ? { custom: input.custom } : {}),
    updatedAt: new Date(),
  };
  let id = input.id;
  const what = `${labelOf(PAYMENT_METHODS, values.method)} de ${money(amount)}`;
  if (id) {
    await db.update(s.payments).set(values).where(eq(s.payments.id, id));
    await log("payment", id, input.clientId, "update", `Versement modifié : ${what}`);
  } else {
    const [row] = await db.insert(s.payments).values(values).returning({ id: s.payments.id });
    id = row.id;
    await log("payment", id, input.clientId, "create", `Versement reçu : ${what}`);
  }
  refresh();
  return { ok: true, data: { id }, message: input.id ? "Versement enregistré" : `Versement de ${money(amount)} enregistré` };
}

export async function setPaymentStatus(ids: number[], status: PaymentStatus): Promise<Result> {
  const db = await ctx();
  const rows = await db.select().from(s.payments).where(inArray(s.payments.id, ids));
  await db.update(s.payments).set({ status, updatedAt: new Date() }).where(inArray(s.payments.id, ids));
  for (const p of rows) {
    await log(
      "payment",
      p.id,
      p.clientId,
      "status",
      `${labelOf(PAYMENT_METHODS, p.method)} ${p.reference ? `n° ${p.reference} ` : ""}(${money(p.amount)}) : ${labelOf(PAYMENT_STATUS, status).toLowerCase()}${status === "rejete" ? " — la dette est rétablie" : ""}`,
    );
  }
  refresh();
  const msg =
    status === "rejete"
      ? "Marqué comme rejeté, la dette est rétablie"
      : status === "encaisse"
        ? "Marqué comme encaissé"
        : "Marqué comme à encaisser";
  return { ok: true, message: msg };
}

/* =====================================================================
   Credit notes (avoirs / retours)
   ===================================================================== */

export type CreditInput = {
  id?: number;
  clientId: number;
  orderId?: number | null;
  date: string;
  reason?: string | null;
  lines: CreditLine[];
  restock: boolean;
  amount?: number | string | null;
};

export async function saveCredit(input: CreditInput): Promise<Result<{ id: number }>> {
  const db = await ctx();
  if (!input.clientId) return fail("Choisissez un client.");
  const lines = input.lines.filter((l) => l.units > 0 && clean(l.productName));
  const amount = lines.length ? round2(lines.reduce((n, l) => n + l.units * l.unitPrice, 0)) : numOrNull(input.amount);
  if (!amount || amount <= 0) return fail("Ajoutez des produits retournés ou un montant.");
  const values = {
    clientId: input.clientId,
    orderId: input.orderId || null,
    date: input.date || todayISO(),
    reason: clean(input.reason),
    lines,
    restock: input.restock,
    amount,
    updatedAt: new Date(),
  };
  let id = input.id;
  if (id) {
    await db.update(s.creditNotes).set(values).where(eq(s.creditNotes.id, id));
    await log("credit", id, input.clientId, "update", `Avoir modifié : ${money(amount)}`);
  } else {
    const number = await nextNumber("AV");
    const [row] = await db.insert(s.creditNotes).values({ ...values, number }).returning({ id: s.creditNotes.id });
    id = row.id;
    await log("credit", id, input.clientId, "create", `Avoir ${number} : ${money(amount)}${values.reason ? ` (${values.reason})` : ""}`);
  }
  refresh();
  return { ok: true, data: { id }, message: input.id ? "Avoir enregistré" : `Avoir de ${money(amount)} créé` };
}

/* =====================================================================
   Expenses
   ===================================================================== */

export async function saveExpense(input: {
  id?: number;
  date: string;
  category: string;
  amount: number | string;
  description?: string | null;
  custom?: Custom;
}): Promise<Result<{ id: number }>> {
  const db = await ctx();
  const amount = numOrNull(input.amount);
  if (!amount || amount <= 0) return fail("Le montant doit être supérieur à zéro.");
  const category = clean(input.category) ?? "Autre";
  const values = {
    date: input.date || todayISO(),
    category,
    amount,
    description: clean(input.description),
    ...(input.custom ? { custom: input.custom } : {}),
    updatedAt: new Date(),
  };
  let id = input.id;
  if (id) await db.update(s.expenses).set(values).where(eq(s.expenses.id, id));
  else {
    const [row] = await db.insert(s.expenses).values(values).returning({ id: s.expenses.id });
    id = row.id;
  }
  await log("expense", id, null, input.id ? "update" : "create", `Dépense ${category} : ${money(amount)}`);
  refresh();
  return { ok: true, data: { id }, message: input.id ? "Dépense enregistrée" : "Dépense ajoutée" };
}

/* =====================================================================
   Visits (tournées)
   ===================================================================== */

export async function saveVisit(input: {
  id?: number;
  clientId: number;
  date: string;
  status: VisitStatus;
  notes?: string | null;
}): Promise<Result> {
  const db = await ctx();
  if (!input.clientId) return fail("Choisissez un client.");
  const values = { clientId: input.clientId, date: input.date || todayISO(), status: input.status, notes: clean(input.notes), updatedAt: new Date() };
  if (input.id) await db.update(s.visits).set(values).where(eq(s.visits.id, input.id));
  else await db.insert(s.visits).values(values);
  await log("visit", input.id ?? null, input.clientId, input.id ? "update" : "create", `Visite ${input.id ? "modifiée" : "planifiée"} le ${values.date}`);
  refresh();
  return { ok: true, message: input.id ? "Visite enregistrée" : "Visite planifiée" };
}

export async function planVisits(clientIds: number[], date: string): Promise<Result> {
  const db = await ctx();
  if (!clientIds.length) return fail("Choisissez au moins un client.");
  await db.insert(s.visits).values(clientIds.map((clientId) => ({ clientId, date, status: "prevue" as const })));
  for (const c of clientIds) await log("visit", null, c, "create", `Visite planifiée le ${date}`);
  refresh();
  return { ok: true, message: `${clientIds.length} visite(s) planifiée(s)` };
}

export async function setVisitStatus(ids: number[], status: VisitStatus): Promise<Result> {
  const db = await ctx();
  await db.update(s.visits).set({ status, updatedAt: new Date() }).where(inArray(s.visits.id, ids));
  refresh();
  return { ok: true, message: status === "faite" ? "Visite marquée comme faite" : status === "annulee" ? "Visite annulée" : "Visite replanifiée" };
}

export async function moveVisits(ids: number[], date: string): Promise<Result> {
  const db = await ctx();
  await db.update(s.visits).set({ date, status: "prevue", updatedAt: new Date() }).where(inArray(s.visits.id, ids));
  refresh();
  return { ok: true, message: "Visite déplacée" };
}

/* =====================================================================
   Targets, settings
   ===================================================================== */

export async function saveTarget(month: string, amount: number | null): Promise<Result> {
  const db = await ctx();
  if (amount == null || amount <= 0) await db.delete(s.targets).where(eq(s.targets.month, month));
  else
    await db.insert(s.targets).values({ month, amount }).onConflictDoUpdate({ target: s.targets.month, set: { amount } });
  refresh();
  return { ok: true, message: "Objectif enregistré" };
}

export async function saveSettings(patch: Record<string, unknown>): Promise<Result> {
  const db = await ctx();
  const allowed = ["company", "defaultTermsDays", "defaultCommission", "autoLockMinutes"];
  for (const [key, value] of Object.entries(patch)) {
    if (!allowed.includes(key)) continue;
    await db.insert(s.settings).values({ key, value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
  }
  refresh();
  return { ok: true, message: "Paramètres enregistrés" };
}

/* =====================================================================
   Delete / undo / trash
   ===================================================================== */

const TABLES = {
  client: s.clients,
  order: s.orders,
  payment: s.payments,
  credit: s.creditNotes,
  product: s.products,
  expense: s.expenses,
  visit: s.visits,
} as const;
export type Entity = keyof typeof TABLES;

export async function softDelete(entity: Entity, ids: number[]): Promise<Result<{ at: string }>> {
  const db = await ctx();
  if (!ids.length) return fail("Rien à supprimer.");
  const at = new Date();
  const t = TABLES[entity];
  await db.update(t).set({ deletedAt: at }).where(and(inArray(t.id, ids), isNull(t.deletedAt)));
  if (entity === "client") {
    for (const child of [s.orders, s.payments, s.creditNotes, s.visits]) {
      await db.update(child).set({ deletedAt: at }).where(and(inArray(child.clientId, ids), isNull(child.deletedAt)));
    }
  }
  await log(entity, ids.length === 1 ? ids[0] : null, entity === "client" && ids.length === 1 ? ids[0] : null, "delete", `${ids.length} élément(s) mis à la corbeille`);
  refresh();
  return { ok: true, data: { at: at.toISOString() }, message: `${ids.length > 1 ? `${ids.length} éléments supprimés` : "Supprimé"}` };
}

export async function restore(entity: Entity, ids: number[], at?: string): Promise<Result> {
  const db = await ctx();
  const t = TABLES[entity];
  await db.update(t).set({ deletedAt: null }).where(inArray(t.id, ids));
  if (entity === "client" && at) {
    const when = new Date(at);
    for (const child of [s.orders, s.payments, s.creditNotes, s.visits]) {
      await db.update(child).set({ deletedAt: null }).where(and(inArray(child.clientId, ids), eq(child.deletedAt, when)));
    }
  }
  refresh();
  return { ok: true, message: "Restauré" };
}

export async function listTrash() {
  const db = await ctx();
  const [cl, or, pa, cr, pr, ex, vi] = await Promise.all([
    db.select({ id: s.clients.id, label: s.clients.name, at: s.clients.deletedAt }).from(s.clients).where(isNotNull(s.clients.deletedAt)),
    db.select({ id: s.orders.id, label: s.orders.number, at: s.orders.deletedAt, amount: s.orders.total }).from(s.orders).where(isNotNull(s.orders.deletedAt)),
    db.select({ id: s.payments.id, label: s.payments.method, at: s.payments.deletedAt, amount: s.payments.amount }).from(s.payments).where(isNotNull(s.payments.deletedAt)),
    db.select({ id: s.creditNotes.id, label: s.creditNotes.number, at: s.creditNotes.deletedAt, amount: s.creditNotes.amount }).from(s.creditNotes).where(isNotNull(s.creditNotes.deletedAt)),
    db.select({ id: s.products.id, label: s.products.name, at: s.products.deletedAt }).from(s.products).where(isNotNull(s.products.deletedAt)),
    db.select({ id: s.expenses.id, label: s.expenses.category, at: s.expenses.deletedAt, amount: s.expenses.amount }).from(s.expenses).where(isNotNull(s.expenses.deletedAt)),
    db.select({ id: s.visits.id, label: s.visits.date, at: s.visits.deletedAt }).from(s.visits).where(isNotNull(s.visits.deletedAt)),
  ]);
  const tag = <T extends { at: Date | null }>(entity: Entity, kind: string, rows: T[]) =>
    rows.map((r) => ({ ...r, entity, kind, at: r.at?.toISOString() ?? "" }));
  return [
    ...tag("client", "Client", cl),
    ...tag("order", "Commande", or),
    ...tag("payment", "Versement", pa.map((p) => ({ ...p, label: labelOf(PAYMENT_METHODS, p.label) }))),
    ...tag("credit", "Avoir", cr),
    ...tag("product", "Produit", pr),
    ...tag("expense", "Dépense", ex),
    ...tag("visit", "Visite", vi),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)) as {
    id: number;
    label: string;
    at: string;
    amount?: number;
    entity: Entity;
    kind: string;
  }[];
}

export async function purge(entity: Entity, ids: number[]): Promise<Result> {
  const db = await ctx();
  const t = TABLES[entity];
  try {
    if (entity === "client") {
      for (const id of ids) {
        const os = await db.select({ id: s.orders.id }).from(s.orders).where(eq(s.orders.clientId, id));
        const oids = os.map((o) => o.id);
        await db.delete(s.payments).where(eq(s.payments.clientId, id));
        await db.delete(s.creditNotes).where(eq(s.creditNotes.clientId, id));
        await db.delete(s.visits).where(eq(s.visits.clientId, id));
        if (oids.length) {
          await db.delete(s.attachments).where(and(eq(s.attachments.entity, "order"), inArray(s.attachments.entityId, oids)));
          await db.delete(s.orders).where(inArray(s.orders.id, oids));
        }
      }
    }
    await db.delete(t).where(and(inArray(t.id, ids), isNotNull(t.deletedAt)));
  } catch {
    return fail("Impossible de supprimer définitivement : cet élément est encore utilisé ailleurs.");
  }
  refresh();
  return { ok: true, message: "Supprimé définitivement" };
}

/* =====================================================================
   Custom fields & inline edit
   ===================================================================== */

const CUSTOM_TABLES = { client: s.clients, order: s.orders, product: s.products, payment: s.payments, expense: s.expenses } as const;
export type CustomEntity = keyof typeof CUSTOM_TABLES;

export async function createField(input: { entity: CustomEntity; label: string; type: FieldType; options?: string[] }): Promise<Result<{ key: string }>> {
  const db = await ctx();
  const label = clean(input.label);
  if (!label) return fail("Donnez un nom à la colonne.");
  const base =
    label
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "champ";
  const existing = await db.select().from(s.fieldDefinitions).where(eq(s.fieldDefinitions.entity, input.entity));
  let key = base;
  let i = 2;
  while (existing.some((f) => f.key === key)) key = `${base}_${i++}`;
  await db.insert(s.fieldDefinitions).values({
    entity: input.entity,
    key,
    label,
    type: input.type,
    options: (input.options ?? []).map((o) => o.trim()).filter(Boolean),
    position: existing.length,
  });
  refresh();
  return { ok: true, data: { key }, message: `Colonne « ${label} » ajoutée` };
}

export async function updateField(id: number, patch: { label?: string; options?: string[] }): Promise<Result> {
  const db = await ctx();
  await db
    .update(s.fieldDefinitions)
    .set({
      ...(patch.label ? { label: patch.label.trim() } : {}),
      ...(patch.options ? { options: patch.options.map((o) => o.trim()).filter(Boolean) } : {}),
    })
    .where(eq(s.fieldDefinitions.id, id));
  refresh();
  return { ok: true, message: "Colonne modifiée" };
}

export async function deleteField(id: number): Promise<Result> {
  const db = await ctx();
  await db.delete(s.fieldDefinitions).where(eq(s.fieldDefinitions.id, id));
  refresh();
  return { ok: true, message: "Colonne supprimée" };
}

export async function updateCustom(entity: CustomEntity, id: number, key: string, value: unknown): Promise<Result> {
  const db = await ctx();
  const t = CUSTOM_TABLES[entity];
  const [row] = await db.select({ custom: t.custom }).from(t).where(eq(t.id, id));
  if (!row) return fail("Élément introuvable.");
  const next = { ...(row.custom ?? {}), [key]: value === "" ? null : value };
  await db.update(t).set({ custom: next }).where(eq(t.id, id));
  refresh();
  return { ok: true };
}

/* =====================================================================
   Saved views
   ===================================================================== */

export async function listViews(tableId: string) {
  const db = await ctx();
  const rows = await db.select().from(s.savedViews).where(eq(s.savedViews.tableId, tableId)).orderBy(s.savedViews.name);
  return rows.map((r) => ({ id: r.id, name: r.name, state: r.state }));
}

export async function saveView(tableId: string, name: string, state: Record<string, unknown>): Promise<Result> {
  const db = await ctx();
  const n = clean(name);
  if (!n) return fail("Donnez un nom à la vue.");
  // Same name on the same table replaces the previous view.
  await db.delete(s.savedViews).where(and(eq(s.savedViews.tableId, tableId), eq(s.savedViews.name, n)));
  await db.insert(s.savedViews).values({ tableId, name: n, state });
  return { ok: true, message: `Vue « ${n} » enregistrée` };
}

export async function deleteView(id: number): Promise<Result> {
  const db = await ctx();
  await db.delete(s.savedViews).where(eq(s.savedViews.id, id));
  return { ok: true, message: "Vue supprimée" };
}

/* =====================================================================
   Attachments (photos)
   ===================================================================== */

export async function uploadAttachment(form: FormData): Promise<Result> {
  const db = await ctx();
  const file = form.get("file") as File | null;
  const entity = String(form.get("entity") ?? "");
  const entityId = Number(form.get("entityId"));
  if (!file || !entity || !entityId) return fail("Fichier manquant.");
  if (file.size > 10 * 1024 * 1024) return fail("Fichier trop lourd (10 Mo maximum).");
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const name = `${entity}-${entityId}-${Date.now()}-${safe}`;
  let url: string;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`qehba/${name}`, file, { access: "public", addRandomSuffix: true });
    url = blob.url;
  } else {
    if (process.env.VERCEL) return fail("Stockage de photos non configuré : ajoutez Vercel Blob au projet.");
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
    url = `/uploads/${name}`;
  }
  await db.insert(s.attachments).values({ entity, entityId, url, name: file.name, size: file.size });
  refresh();
  return { ok: true, message: "Photo ajoutée" };
}

export async function deleteAttachment(id: number): Promise<Result> {
  const db = await ctx();
  const [a] = await db.select().from(s.attachments).where(eq(s.attachments.id, id));
  if (!a) return fail("Photo introuvable.");
  if (a.url.startsWith("http") && process.env.BLOB_READ_WRITE_TOKEN) {
    const { del } = await import("@vercel/blob");
    await del(a.url).catch(() => {});
  }
  await db.delete(s.attachments).where(eq(s.attachments.id, id));
  refresh();
  return { ok: true, message: "Photo supprimée" };
}

/* =====================================================================
   Import (Excel) — rows already mapped to field keys on the client
   ===================================================================== */

type Row = Record<string, unknown>;

export async function importRows(entity: "client" | "product" | "payment" | "expense" | "order", rows: Row[]): Promise<Result<{ created: number; skipped: number; errors: string[] }>> {
  const db = await ctx();
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  const L = await getLedger();
  const settings = await getRawSettings();
  const clientByName = new Map(L.clients.map((c) => [c.name.trim().toLowerCase(), c.id]));
  const productByKey = new Map<string, (typeof L.products)[number]>();
  for (const p of L.products) {
    productByKey.set(p.name.trim().toLowerCase(), p);
    if (p.ref) productByKey.set(p.ref.trim().toLowerCase(), p);
  }
  const dateOf = (v: unknown) => {
    if (!v) return todayISO();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const t = String(v).trim();
    const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
    return todayISO();
  };
  const clientIdOf = async (name: unknown, createIfMissing: boolean) => {
    const n = clean(name);
    if (!n) return null;
    const k = n.toLowerCase();
    if (clientByName.has(k)) return clientByName.get(k)!;
    if (!createIfMissing) return null;
    const [row] = await db.insert(s.clients).values({ name: n }).returning({ id: s.clients.id });
    clientByName.set(k, row.id);
    return row.id;
  };

  if (entity === "order") {
    // One row per line, grouped by order number (or client+date when no number).
    const groups = new Map<string, Row[]>();
    rows.forEach((r, i) => {
      const k = clean(r.number) ?? `${clean(r.client) ?? ""}|${dateOf(r.date)}|${clean(r.number) ? "" : i}`;
      const g = groups.get(k) ?? [];
      g.push(r);
      groups.set(k, g);
    });
    for (const [, g] of groups) {
      const first = g[0];
      const clientId = await clientIdOf(first.client, true);
      if (!clientId) {
        skipped++;
        errors.push(`Ligne sans client ignorée`);
        continue;
      }
      const items: OrderLineInput[] = [];
      for (const r of g) {
        const name = clean(r.product);
        if (!name) continue;
        const p = productByKey.get(name.toLowerCase());
        const perCarton = numOrNull(r.unitsPerCarton) ?? p?.unitsPerCarton ?? 1;
        const units = (numOrNull(r.units) ?? 0) + (numOrNull(r.cartons) ?? 0) * perCarton;
        items.push({
          productId: p?.id ?? null,
          productName: p?.name ?? name,
          unitsPerCarton: perCarton,
          units,
          unitPrice: numOrNull(r.unitPrice) ?? p?.unitPrice ?? 0,
          discountPct: numOrNull(r.discountPct) ?? 0,
        });
      }
      const date = dateOf(first.date);
      const res = await saveOrder({
        clientId,
        date,
        dueDate: first.dueDate ? dateOf(first.dueDate) : addDays(date, settings.defaultTermsDays),
        status: "livree",
        discountPct: 0,
        notes: clean(first.notes),
        items,
      });
      if (res.ok) created++;
      else {
        skipped++;
        errors.push(res.error);
      }
    }
    refresh();
    return { ok: true, data: { created, skipped, errors: errors.slice(0, 20) }, message: `${created} commande(s) importée(s)` };
  }

  for (const [i, r] of rows.entries()) {
    try {
      if (entity === "client") {
        const name = clean(r.name);
        if (!name) {
          skipped++;
          continue;
        }
        if (clientByName.has(name.toLowerCase())) {
          skipped++;
          errors.push(`Ligne ${i + 2} : « ${name} » existe déjà`);
          continue;
        }
        const res = await saveClient({
          name,
          chain: r.chain as string,
          city: r.city as string,
          wilaya: r.wilaya as string,
          address: r.address as string,
          phone: r.phone as string,
          email: r.email as string,
          tags: r.tags ? String(r.tags).split(/[,;]/) : [],
          creditLimit: r.creditLimit as string,
          paymentTermsDays: r.paymentTermsDays as string,
          discountPct: r.discountPct as string,
          notes: r.notes as string,
        });
        if (res.ok) {
          created++;
          clientByName.set(name.toLowerCase(), res.data!.id);
        } else skipped++;
      } else if (entity === "product") {
        const name = clean(r.name);
        if (!name) {
          skipped++;
          continue;
        }
        if (productByKey.has(name.toLowerCase()) || (r.ref && productByKey.has(String(r.ref).toLowerCase()))) {
          skipped++;
          errors.push(`Ligne ${i + 2} : « ${name} » existe déjà`);
          continue;
        }
        const res = await saveProduct({
          name,
          ref: r.ref as string,
          category: r.category as string,
          unitLabel: r.unitLabel as string,
          unitsPerCarton: r.unitsPerCarton as string,
          unitPrice: r.unitPrice as string,
          costPrice: r.costPrice as string,
          commissionRate: r.commissionRate as string,
          lowStockUnits: r.lowStockUnits as string,
          initialStock: r.stock as string,
        });
        if (res.ok) created++;
        else skipped++;
      } else if (entity === "payment") {
        const clientId = await clientIdOf(r.client, false);
        if (!clientId) {
          skipped++;
          errors.push(`Ligne ${i + 2} : client « ${String(r.client ?? "")} » introuvable`);
          continue;
        }
        const m = String(r.method ?? "").toLowerCase();
        const method: PaymentMethod = m.startsWith("ch") ? "cheque" : m.startsWith("tr") ? "traite" : m.startsWith("vi") ? "virement" : "especes";
        const res = await savePayment({
          clientId,
          date: dateOf(r.date),
          amount: r.amount as string,
          method,
          reference: r.reference as string,
          bank: r.bank as string,
          dueDate: r.dueDate ? dateOf(r.dueDate) : null,
          notes: r.notes as string,
        });
        if (res.ok) created++;
        else {
          skipped++;
          errors.push(`Ligne ${i + 2} : ${res.error}`);
        }
      } else if (entity === "expense") {
        const res = await saveExpense({
          date: dateOf(r.date),
          category: (r.category as string) || "Autre",
          amount: r.amount as string,
          description: r.description as string,
        });
        if (res.ok) created++;
        else {
          skipped++;
          errors.push(`Ligne ${i + 2} : ${res.error}`);
        }
      }
    } catch {
      skipped++;
      errors.push(`Ligne ${i + 2} : erreur inattendue`);
    }
  }
  refresh();
  return { ok: true, data: { created, skipped, errors: errors.slice(0, 20) }, message: `${created} ligne(s) importée(s)` };
}

/* =====================================================================
   Backup (all data, turned into an Excel file on the client)
   ===================================================================== */

export async function getBackup() {
  await ctx();
  const L = await getLedger();
  const [expenses, targets] = await Promise.all([getExpenses(), getTargets()]);
  return {
    clients: L.clients,
    orders: L.orders,
    items: L.items.filter((it) => L.orders.some((o) => o.id === it.orderId)),
    payments: L.payments,
    credits: L.credits.map((c) => ({ ...c, lines: c.lines.map((l) => `${l.units} × ${l.productName}`).join(", ") })),
    products: L.products,
    visits: L.visits,
    expenses,
    targets,
  };
}

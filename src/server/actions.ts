"use server";

import { and, eq, isNull } from "drizzle-orm";
import { schema as s } from "@/db";
import { todayISO } from "@/lib/dates";
import { buildLedger, EPS, splitPayment } from "@/lib/ledger";
import { money, normalize } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { loadData, type Company } from "./data";
import { clean, ctx, fail, isISODate, nextNumber, refresh, toAmount, type Result } from "./helpers";

const METHODS = new Set(PAYMENT_METHODS.map((m) => m.value));
const methodOr = (v: unknown, keep?: string) => (typeof v === "string" && (METHODS.has(v) || v === keep) ? v : "especes");

async function guard<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    // redirect() from requireAuth must propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return fail("L'enregistrement a échoué. Vérifiez la connexion et réessayez.");
  }
}

async function findDuplicateClient(name: string, exceptId?: number) {
  const L = await loadData();
  const n = normalize(name);
  return L.raw.clients.find((c) => c.id !== exceptId && normalize(c.name) === n) ?? null;
}

/* ---------------- Clients ---------------- */

export type ClientInput = { id?: number; name: string; phone?: string; city?: string; address?: string; notes?: string };

export async function saveClient(input: ClientInput): Promise<Result<{ id: number }>> {
  return guard(async () => {
    const db = await ctx();
    const name = clean(input.name);
    if (!name) return fail("Indiquez le nom du client.");
    const dup = await findDuplicateClient(name, input.id);
    if (dup) return fail(`Un client « ${dup.name} » existe déjà.`);
    const values = { name, phone: clean(input.phone), city: clean(input.city), address: clean(input.address), notes: clean(input.notes), updatedAt: new Date() };
    let id = input.id;
    if (id) {
      await db.update(s.clients).set(values).where(eq(s.clients.id, id));
    } else {
      const [row] = await db.insert(s.clients).values(values).returning({ id: s.clients.id });
      id = row.id;
    }
    refresh();
    return { ok: true, data: { id }, message: input.id ? "Client modifié." : "Client ajouté." };
  });
}

export async function deleteClient(id: number): Promise<Result<{ token: string }>> {
  return guard(async () => {
    const db = await ctx();
    const at = new Date();
    await db.update(s.payments).set({ deletedAt: at }).where(and(eq(s.payments.clientId, id), isNull(s.payments.deletedAt)));
    await db.update(s.orders).set({ deletedAt: at }).where(and(eq(s.orders.clientId, id), isNull(s.orders.deletedAt)));
    await db.update(s.clients).set({ deletedAt: at }).where(eq(s.clients.id, id));
    refresh();
    return { ok: true, data: { token: at.toISOString() }, message: "Client supprimé." };
  });
}

export async function restoreClient(id: number, token: string): Promise<Result> {
  return guard(async () => {
    const db = await ctx();
    const at = new Date(token);
    await db.update(s.clients).set({ deletedAt: null }).where(and(eq(s.clients.id, id), eq(s.clients.deletedAt, at)));
    await db.update(s.orders).set({ deletedAt: null }).where(and(eq(s.orders.clientId, id), eq(s.orders.deletedAt, at)));
    await db.update(s.payments).set({ deletedAt: null }).where(and(eq(s.payments.clientId, id), eq(s.payments.deletedAt, at)));
    refresh();
    return { ok: true, message: "Client restauré." };
  });
}

/* ---------------- Orders ---------------- */

export type OrderInput = {
  id?: number;
  clientId?: number | null;
  /** Create the client in the same step. */
  newClient?: { name: string; phone?: string } | null;
  number?: string;
  date?: string;
  total: number | string;
  notes?: string;
  /** Only when creating: money received with the order. */
  paidNow?: { amount: number | string; method?: string } | null;
};

export async function saveOrder(input: OrderInput): Promise<Result<{ id: number; clientId: number }>> {
  return guard(async () => {
    const db = await ctx();
    const total = toAmount(input.total);
    if (total == null || total <= 0) return fail("Indiquez le montant de la commande.");
    const date = isISODate(input.date) ? input.date : todayISO();
    const paidNow = !input.id && input.paidNow ? toAmount(input.paidNow.amount) : null;
    if (paidNow != null && paidNow < 0) return fail("Le montant payé n'est pas valide.");
    if (paidNow != null && paidNow > total + EPS) return fail(`Le montant payé dépasse le total (${money(total)}).`);

    let clientId = input.clientId ?? null;
    if (!clientId && input.newClient) {
      const name = clean(input.newClient.name);
      if (!name) return fail("Indiquez le nom du nouveau client.");
      const dup = await findDuplicateClient(name);
      if (dup) {
        clientId = dup.id; // Same name: use the existing client instead of creating a duplicate.
      } else {
        const [row] = await db.insert(s.clients).values({ name, phone: clean(input.newClient.phone) }).returning({ id: s.clients.id });
        clientId = row.id;
      }
    }
    if (!clientId) return fail("Choisissez un client.");

    const notes = clean(input.notes);
    let id = input.id;
    if (id) {
      const [before] = await db.select({ clientId: s.orders.clientId, number: s.orders.number }).from(s.orders).where(eq(s.orders.id, id));
      if (!before) return fail("Cette commande n'existe plus.");
      await db
        .update(s.orders)
        .set({ clientId, date, total, notes, number: clean(input.number) ?? before.number, updatedAt: new Date() })
        .where(eq(s.orders.id, id));
      // Payments follow their order when it is moved to another client.
      if (before.clientId !== clientId) await db.update(s.payments).set({ clientId }).where(eq(s.payments.orderId, id));
    } else {
      const number = clean(input.number) ?? (await nextNumber("CMD", Number(date.slice(0, 4))));
      const [row] = await db.insert(s.orders).values({ clientId, date, total, notes, number }).returning({ id: s.orders.id });
      id = row.id;
      if (paidNow && paidNow > EPS) {
        await db.insert(s.payments).values({ clientId, orderId: id, date, amount: paidNow, method: methodOr(input.paidNow?.method) });
      }
    }
    refresh();
    return { ok: true, data: { id, clientId }, message: input.id ? "Commande modifiée." : "Commande enregistrée." };
  });
}

export async function deleteOrder(id: number): Promise<Result<{ token: string }>> {
  return guard(async () => {
    const db = await ctx();
    const at = new Date();
    await db.update(s.payments).set({ deletedAt: at }).where(and(eq(s.payments.orderId, id), isNull(s.payments.deletedAt)));
    await db.update(s.orders).set({ deletedAt: at }).where(eq(s.orders.id, id));
    refresh();
    return { ok: true, data: { token: at.toISOString() }, message: "Commande supprimée." };
  });
}

export async function restoreOrder(id: number, token: string): Promise<Result> {
  return guard(async () => {
    const db = await ctx();
    const at = new Date(token);
    await db.update(s.orders).set({ deletedAt: null }).where(and(eq(s.orders.id, id), eq(s.orders.deletedAt, at)));
    await db.update(s.payments).set({ deletedAt: null }).where(and(eq(s.payments.orderId, id), eq(s.payments.deletedAt, at)));
    refresh();
    return { ok: true, message: "Commande restaurée." };
  });
}

/* ---------------- Payments ---------------- */

export type PaymentInput = { id?: number; orderId: number; amount: number | string; date?: string; method?: string; notes?: string };

export async function savePayment(input: PaymentInput): Promise<Result<{ id: number }>> {
  return guard(async () => {
    const db = await ctx();
    const amount = toAmount(input.amount);
    if (amount == null || amount <= 0) return fail("Indiquez le montant payé.");
    const data = await loadData();
    const L = buildLedger(data.raw, data.today);
    const order = L.orderById.get(input.orderId);
    if (!order) return fail("Cette commande n'existe plus.");
    const own = input.id ? order.allocations.filter((a) => a.paymentId === input.id).reduce((n, a) => n + a.amount, 0) : 0;
    const max = Math.round((order.balance + own) * 100) / 100;
    if (amount > max + EPS) {
      return fail(max > EPS ? `Le montant dépasse le reste à payer (${money(max)}).` : "Cette commande est déjà payée.");
    }
    const existing = input.id ? data.raw.payments.find((p) => p.id === input.id) : undefined;
    const values = {
      orderId: order.id,
      clientId: order.clientId,
      amount,
      date: isISODate(input.date) ? input.date : todayISO(),
      method: methodOr(input.method, existing?.method),
      notes: clean(input.notes),
      reference: null,
      updatedAt: new Date(),
    };
    let id = input.id;
    if (id) {
      await db.update(s.payments).set(values).where(eq(s.payments.id, id));
    } else {
      const [row] = await db.insert(s.payments).values(values).returning({ id: s.payments.id });
      id = row.id;
    }
    refresh();
    const settled = amount >= max - EPS;
    return { ok: true, data: { id }, message: input.id ? "Paiement modifié." : settled ? "Paiement enregistré. Commande payée." : "Paiement enregistré." };
  });
}

/** One amount from the client, split over their unpaid orders, oldest first. */
export async function payClient(input: { clientId: number; amount: number | string; date?: string; method?: string; notes?: string }): Promise<Result<{ orders: number }>> {
  return guard(async () => {
    const db = await ctx();
    const amount = toAmount(input.amount);
    if (amount == null || amount <= 0) return fail("Indiquez le montant payé.");
    const data = await loadData();
    const L = buildLedger(data.raw, data.today);
    const client = L.clientById.get(input.clientId);
    if (!client) return fail("Ce client n'existe plus.");
    const debt = Math.round((client.currentDebt + client.oldDebt) * 100) / 100;
    if (debt <= EPS) return fail("Ce client ne doit rien.");
    if (amount > debt + EPS) return fail(`Le client ne doit que ${money(debt)}.`);
    const { parts } = splitPayment(L.orders.filter((o) => o.clientId === client.id), amount);
    const date = isISODate(input.date) ? input.date : todayISO();
    const method = methodOr(input.method);
    const notes = clean(input.notes);
    await db.insert(s.payments).values(parts.map((p) => ({ clientId: client.id, orderId: p.orderId, amount: p.amount, date, method, notes })));
    refresh();
    return { ok: true, data: { orders: parts.length }, message: parts.length > 1 ? `Paiement réparti sur ${parts.length} commandes.` : "Paiement enregistré." };
  });
}

export async function deletePayment(id: number): Promise<Result<{ token: string }>> {
  return guard(async () => {
    const db = await ctx();
    const at = new Date();
    await db.update(s.payments).set({ deletedAt: at }).where(eq(s.payments.id, id));
    refresh();
    return { ok: true, data: { token: at.toISOString() }, message: "Paiement supprimé." };
  });
}

export async function restorePayment(id: number, token: string): Promise<Result> {
  return guard(async () => {
    const db = await ctx();
    await db.update(s.payments).set({ deletedAt: null }).where(and(eq(s.payments.id, id), eq(s.payments.deletedAt, new Date(token))));
    refresh();
    return { ok: true, message: "Paiement restauré." };
  });
}

/* ---------------- Settings ---------------- */

export async function saveCompany(input: Company): Promise<Result> {
  return guard(async () => {
    const db = await ctx();
    const value = { name: clean(input.name) ?? "", phone: clean(input.phone) ?? "", address: clean(input.address) ?? "" };
    await db.insert(s.settings).values({ key: "company", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
    refresh();
    return { ok: true, message: "Informations enregistrées." };
  });
}

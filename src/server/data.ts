import "server-only";
import { and, asc, isNull, ne } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { todayISO } from "@/lib/dates";
import type { RawData } from "@/lib/ledger";

export type Company = { name: string; phone: string; address: string };

export type AppData = { today: string; raw: RawData; company: Company };

const iso = (v: Date | string) => (typeof v === "string" ? v : v.toISOString());

export async function getCompany(): Promise<Company> {
  const db = await getDb();
  const rows = await db.select().from(s.settings);
  const c = (rows.find((r) => r.key === "company")?.value ?? {}) as Partial<Company>;
  return { name: c.name ?? "", phone: c.phone ?? "", address: c.address ?? "" };
}

/** Everything the app shows, in one round trip. Calculations happen in src/lib/ledger.ts. */
export async function loadData(): Promise<AppData> {
  const db = await getDb();
  const [clients, orders, payments, company] = await Promise.all([
    db
      .select({
        id: s.clients.id,
        name: s.clients.name,
        phone: s.clients.phone,
        city: s.clients.city,
        address: s.clients.address,
        notes: s.clients.notes,
        createdAt: s.clients.createdAt,
      })
      .from(s.clients)
      .where(isNull(s.clients.deletedAt))
      .orderBy(asc(s.clients.name)),
    db
      .select({
        id: s.orders.id,
        number: s.orders.number,
        clientId: s.orders.clientId,
        date: s.orders.date,
        total: s.orders.total,
        notes: s.orders.notes,
        createdAt: s.orders.createdAt,
      })
      .from(s.orders)
      .where(and(isNull(s.orders.deletedAt), ne(s.orders.status, "annulee"))),
    db
      .select({
        id: s.payments.id,
        clientId: s.payments.clientId,
        orderId: s.payments.orderId,
        date: s.payments.date,
        amount: s.payments.amount,
        method: s.payments.method,
        notes: s.payments.notes,
        reference: s.payments.reference,
        createdAt: s.payments.createdAt,
      })
      .from(s.payments)
      .where(and(isNull(s.payments.deletedAt), ne(s.payments.status, "rejete"))),
    getCompany(),
  ]);

  const alive = new Set(clients.map((c) => c.id));
  return {
    today: todayISO(),
    company,
    raw: {
      clients: clients.map((c) => ({ ...c, createdAt: iso(c.createdAt) })),
      orders: orders.filter((o) => alive.has(o.clientId)).map((o) => ({ ...o, createdAt: iso(o.createdAt) })),
      payments: payments
        .filter((p) => alive.has(p.clientId))
        .map(({ reference, ...p }) => ({
          ...p,
          // Legacy cheque numbers were stored apart: show them in the note.
          notes: [reference ? `N° ${reference}` : null, p.notes].filter(Boolean).join(" · ") || null,
          createdAt: iso(p.createdAt),
        })),
    },
  };
}

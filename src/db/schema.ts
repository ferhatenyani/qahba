import { pgTable, integer, text, numeric, date, timestamp, jsonb, index } from "drizzle-orm/pg-core";

/**
 * Only the tables the app still uses. Older tables from the first version
 * (products, visits, expenses…) stay in the database untouched: see drizzle/0001_simplify.sql.
 * Columns that are no longer shown are kept so existing rows stay valid.
 */

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const money = (name: string) => numeric(name, { precision: 14, scale: 2, mode: "number" });
const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updated = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();
const deleted = () => timestamp("deleted_at", { withTimezone: true });
const custom = () => jsonb("custom").$type<Record<string, unknown>>().default({}).notNull();

export const clients = pgTable(
  "clients",
  {
    id: id(),
    name: text("name").notNull(),
    chain: text("chain"),
    city: text("city"),
    wilaya: text("wilaya"),
    address: text("address"),
    mapsUrl: text("maps_url"),
    phone: text("phone"),
    email: text("email"),
    tags: text("tags").array().default([]).notNull(),
    creditLimit: money("credit_limit"),
    paymentTermsDays: integer("payment_terms_days"),
    discountPct: numeric("discount_pct", { precision: 5, scale: 2, mode: "number" }).default(0).notNull(),
    notes: text("notes"),
    custom: custom(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("clients_name_idx").on(t.name)],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    number: text("number").notNull(),
    clientId: integer("client_id").notNull().references(() => clients.id),
    date: date("date").notNull(),
    dueDate: date("due_date"),
    /** Legacy: "annulee" orders are ignored everywhere. New orders keep the default. */
    status: text("status").default("a_livrer").notNull(),
    deliveryNumber: text("delivery_number"),
    deliveredAt: date("delivered_at"),
    discountPct: numeric("discount_pct", { precision: 5, scale: 2, mode: "number" }).default(0).notNull(),
    total: money("total").default(0).notNull(),
    /** "Détails" of the order: free text (what was ordered). */
    notes: text("notes"),
    custom: custom(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("orders_client_idx").on(t.clientId), index("orders_date_idx").on(t.date)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    clientId: integer("client_id").notNull().references(() => clients.id),
    /** New payments always belong to an order. Legacy payments without one are applied to the oldest orders. */
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    amount: money("amount").notNull(),
    method: text("method").default("especes").notNull(),
    /** Legacy: "rejete" payments are ignored. */
    status: text("status").default("encaisse").notNull(),
    reference: text("reference"),
    bank: text("bank"),
    dueDate: date("due_date"),
    notes: text("notes"),
    custom: custom(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("payments_client_idx").on(t.clientId), index("payments_order_idx").on(t.orderId)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
});

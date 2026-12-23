import {
  pgTable,
  integer,
  text,
  numeric,
  date,
  timestamp,
  jsonb,
  boolean,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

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
    chain: text("chain"), // enseigne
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

export const contacts = pgTable("contacts", {
  id: id(),
  clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  phone: text("phone"),
  email: text("email"),
  isPrimary: boolean("is_primary").default(false).notNull(),
});

export const products = pgTable("products", {
  id: id(),
  ref: text("ref"),
  name: text("name").notNull(),
  category: text("category"),
  unitLabel: text("unit_label"), // ex: 1L, 500 ml
  unitsPerCarton: integer("units_per_carton").default(1).notNull(),
  unitPrice: money("unit_price").default(0).notNull(),
  costPrice: money("cost_price"),
  commissionRate: numeric("commission_rate", { precision: 5, scale: 2, mode: "number" }),
  lowStockUnits: integer("low_stock_units").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  custom: custom(),
  createdAt: created(),
  updatedAt: updated(),
  deletedAt: deleted(),
});

export const clientPrices = pgTable(
  "client_prices",
  {
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    unitPrice: money("unit_price").notNull(),
  },
  (t) => [primaryKey({ columns: [t.clientId, t.productId] })],
);

export const stockMovements = pgTable("stock_movements", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  units: integer("units").notNull(), // + entrée, - sortie
  note: text("note"),
  createdAt: created(),
});

export type OrderStatus = "a_livrer" | "partielle" | "livree" | "annulee";

export const orders = pgTable(
  "orders",
  {
    id: id(),
    number: text("number").notNull(),
    clientId: integer("client_id").notNull().references(() => clients.id),
    date: date("date").notNull(),
    dueDate: date("due_date"),
    status: text("status").$type<OrderStatus>().default("a_livrer").notNull(),
    deliveryNumber: text("delivery_number"),
    deliveredAt: date("delivered_at"),
    discountPct: numeric("discount_pct", { precision: 5, scale: 2, mode: "number" }).default(0).notNull(),
    total: money("total").default(0).notNull(),
    notes: text("notes"),
    custom: custom(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("orders_client_idx").on(t.clientId), index("orders_date_idx").on(t.date)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    productName: text("product_name").notNull(),
    unitsPerCarton: integer("units_per_carton").default(1).notNull(),
    units: integer("units").notNull(),
    unitPrice: money("unit_price").notNull(),
    discountPct: numeric("discount_pct", { precision: 5, scale: 2, mode: "number" }).default(0).notNull(),
    lineTotal: money("line_total").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export type PaymentMethod = "especes" | "cheque" | "traite" | "virement";
export type PaymentStatus = "encaisse" | "en_attente" | "rejete";

export const payments = pgTable(
  "payments",
  {
    id: id(),
    clientId: integer("client_id").notNull().references(() => clients.id),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    amount: money("amount").notNull(),
    method: text("method").$type<PaymentMethod>().default("especes").notNull(),
    status: text("status").$type<PaymentStatus>().default("encaisse").notNull(),
    reference: text("reference"), // n° chèque / traite
    bank: text("bank"),
    dueDate: date("due_date"), // échéance chèque / traite
    notes: text("notes"),
    custom: custom(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("payments_client_idx").on(t.clientId)],
);

export type CreditLine = { productId: number | null; productName: string; units: number; unitPrice: number };

export const creditNotes = pgTable("credit_notes", {
  id: id(),
  number: text("number").notNull(),
  clientId: integer("client_id").notNull().references(() => clients.id),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
  date: date("date").notNull(),
  reason: text("reason"),
  lines: jsonb("lines").$type<CreditLine[]>().default([]).notNull(),
  restock: boolean("restock").default(true).notNull(),
  amount: money("amount").notNull(),
  createdAt: created(),
  updatedAt: updated(),
  deletedAt: deleted(),
});

export const expenses = pgTable("expenses", {
  id: id(),
  date: date("date").notNull(),
  category: text("category").notNull(),
  amount: money("amount").notNull(),
  description: text("description"),
  custom: custom(),
  createdAt: created(),
  updatedAt: updated(),
  deletedAt: deleted(),
});

export type VisitStatus = "prevue" | "faite" | "annulee";

export const visits = pgTable("visits", {
  id: id(),
  clientId: integer("client_id").notNull().references(() => clients.id),
  date: date("date").notNull(),
  status: text("status").$type<VisitStatus>().default("prevue").notNull(),
  notes: text("notes"),
  createdAt: created(),
  updatedAt: updated(),
  deletedAt: deleted(),
});

export const attachments = pgTable("attachments", {
  id: id(),
  entity: text("entity").notNull(),
  entityId: integer("entity_id").notNull(),
  url: text("url").notNull(),
  name: text("name").notNull(),
  size: integer("size").default(0).notNull(),
  createdAt: created(),
});

export const targets = pgTable("targets", {
  month: text("month").primaryKey(), // YYYY-MM
  amount: money("amount").notNull(),
});

export const activity = pgTable(
  "activity",
  {
    id: id(),
    entity: text("entity").notNull(),
    entityId: integer("entity_id"),
    clientId: integer("client_id"),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    createdAt: created(),
  },
  (t) => [index("activity_client_idx").on(t.clientId)],
);

export type FieldType = "text" | "number" | "date" | "select" | "checkbox";

export const fieldDefinitions = pgTable("field_definitions", {
  id: id(),
  entity: text("entity").notNull(),
  key: text("key").notNull(),
  label: text("label").notNull(),
  type: text("type").$type<FieldType>().notNull(),
  options: text("options").array().default([]).notNull(),
  position: integer("position").default(0).notNull(),
});

export const savedViews = pgTable("saved_views", {
  id: id(),
  tableId: text("table_id").notNull(),
  name: text("name").notNull(),
  state: jsonb("state").$type<Record<string, unknown>>().notNull(),
  createdAt: created(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
});

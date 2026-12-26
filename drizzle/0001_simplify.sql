-- Simplified app: clients, orders and payments only.
-- Nothing is dropped. Tables from the first version (products, visits, expenses, credit_notes…) stay as they were.

-- 1. Credit notes (avoirs) become payments of type "avoir" on the same order, so balances do not change.
INSERT INTO "payments" ("client_id", "order_id", "date", "amount", "method", "status", "notes", "created_at", "updated_at")
SELECT "client_id", "order_id", "date", "amount", 'avoir', 'encaisse',
       'Avoir ' || "number" || COALESCE(' : ' || NULLIF("reason", ''), ''), "created_at", "updated_at"
FROM "credit_notes"
WHERE "deleted_at" IS NULL;
--> statement-breakpoint
UPDATE "credit_notes" SET "deleted_at" = now() WHERE "deleted_at" IS NULL;
--> statement-breakpoint

-- 2. Product lines become the order's free-text details.
UPDATE "orders" o
SET "notes" = sub.txt
FROM (
  SELECT "order_id", string_agg("units"::text || ' × ' || "product_name", ', ' ORDER BY "id") AS txt
  FROM "order_items"
  GROUP BY "order_id"
) sub
WHERE sub."order_id" = o."id" AND (o."notes" IS NULL OR o."notes" = '');
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "payments_order_idx" ON "payments" USING btree ("order_id");

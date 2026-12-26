# Qehba

Single-user web app and PWA to follow clients, their orders, the payments received (several partial payments per order) and what is still owed, with statistics. Interface in French, amounts in DZD.

## Run locally

```bash
npm install
npm run seed      # optional: demo data (12 clients and their orders)
npm test          # money calculations (tests/ledger.test.ts)
npm run dev       # http://localhost:3000
```

Without `DATABASE_URL`, the app uses an embedded Postgres stored in `./.data` (created and migrated automatically). Default local login: `admin` / `admin`. This login only works in development.

To start from an empty local database, stop the server and delete the `.data` folder.

## Deploy on Vercel

1. Push this folder to a GitHub repository and import it in Vercel.
2. In the Vercel project: **Storage → Create → Neon (Postgres) → Free plan**, connected to the project. This adds `DATABASE_URL`.
3. Generate your credentials locally:
   ```bash
   node scripts/hash-password.mjs "your password"
   ```
   In **Settings → Environment Variables**, add `AUTH_USERNAME`, plus `AUTH_PASSWORD_HASH` and `JWT_SECRET` from the output.
4. Deploy. The build runs the database migrations (`scripts/migrate.mjs`) before `next build`.

To change the password later: generate a new hash, replace `AUTH_PASSWORD_HASH` in Vercel and redeploy. Changing `JWT_SECRET` signs out every device.

## Security

- One account, defined by environment variables. There is no signup page.
- Session: signed JWT (HS256, `jose`) in an `httpOnly`, `Secure`, `SameSite=Lax` cookie, valid for 30 days. It is checked in `src/proxy.ts` on every route and again in every server action.
- The password is stored as an scrypt hash. Failed logins are slowed down, and repeated failures are blocked for a growing delay.

## Structure

| Path | Contents |
| --- | --- |
| `src/db/schema.ts` | Tables used by the app: clients, orders, payments, settings |
| `src/lib/ledger.ts` | All money calculations (balances, payment status, anciennes créances). Pure functions, tested |
| `src/lib/stats.ts` | Period statistics and debt aging, built on the ledger |
| `src/server/data.ts` | Loads every client, order and payment in one round trip (layout) |
| `src/server/actions.ts` | All writes (server actions) |
| `src/components/views/` | One view per page. Pages read the data the layout loaded, so moving between them needs no request |
| `src/components/sheets/` | Order detail and forms, opened as sheets through the `?d=` URL parameter (the back button closes them) |
| `public/sw.js` | Service worker (offline reading) |

## How money is computed

- Each payment belongs to an order and pays it up to its total. An order can have any number of payments.
- Money that its order does not need (older payments without an order, or an order whose total was lowered) pays the client's oldest unpaid orders first. What is still left is shown as the client's advance.
- "Encaisser" on a client splits one amount over their unpaid orders, oldest first, and shows the split before saving.
- An order is an **ancienne créance** when something is still owed on it and its date is more than one calendar month before today (Algeria time).
- Reste à payer = total of the orders − payments. Every page, export and statistic uses the same functions.

## Upgrading from the first version

Migration `drizzle/0001_simplify.sql` runs automatically. It drops nothing: products, visits, expenses and the other old tables stay in the database, unused. Credit notes (avoirs) become payments of type "Avoir" on the same order, so balances do not change, and product lines become the order's details text. Cancelled orders and bounced cheques are ignored, as before.

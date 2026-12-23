# Qehba

Single-user web app and PWA for a sales rep who takes orders from supermarkets: clients, orders, payments (cash, cheques, traites), returns, debts, stock, visits, expenses and statistics. Interface in French, amounts in DZD.

## Run locally

```bash
npm install
npm run seed      # optional: demo data (14 stores, 12 products, 64 orders)
npm run dev       # http://localhost:3000
```

Without `DATABASE_URL`, the app uses an embedded Postgres stored in `./.data` (created and migrated automatically). Default local login: `admin` / `admin`. This login only works in development.

To start from an empty local database, stop the server and delete the `.data` folder.

## Deploy on Vercel

1. Push this folder to a GitHub repository and import it in Vercel.
2. In the Vercel project: **Storage → Create → Neon (Postgres) → Free plan**, connected to the project. This adds `DATABASE_URL`.
3. Optional, for photos: **Storage → Create → Blob**. This adds `BLOB_READ_WRITE_TOKEN`.
4. Generate your credentials locally:
   ```bash
   node scripts/hash-password.mjs "your password"
   ```
   In **Settings → Environment Variables**, add `AUTH_USERNAME`, plus `AUTH_PASSWORD_HASH` and `JWT_SECRET` from the output.
5. Deploy. The build runs the database migrations (`scripts/migrate.mjs`) before `next build`.

To change the password later: generate a new hash, replace `AUTH_PASSWORD_HASH` in Vercel and redeploy. Changing `JWT_SECRET` signs out every device.

## Security

- One account, defined by environment variables. There is no signup page.
- Session: signed JWT (HS256, `jose`) in an `httpOnly`, `Secure`, `SameSite=Lax` cookie, valid for 30 days. It is checked in `src/proxy.ts` on every route and again in every server action.
- The password is stored as an scrypt hash. Failed logins are slowed down, and repeated failures are blocked for a growing delay.
- Optional PIN screen lock after inactivity (Paramètres → Sécurité).

## Structure

| Path | Contents |
| --- | --- |
| `src/db/schema.ts` | Tables (Drizzle) |
| `src/server/data.ts` | Ledger: balances, payment status, aging, stock, commission are computed from raw data |
| `src/server/actions.ts` | All writes (server actions) |
| `src/components/table/` | Configurable table: filters, views, columns, selection, export, import |
| `src/components/drawers/`, `src/components/forms/` | Detail drawers and forms, stacked through the `?d=` URL parameter |
| `src/components/views/` | One view per page |
| `public/sw.js` | Service worker (offline reading) |

## How money is computed

- Order balance = total − payments linked to it − credit notes linked to it − general payments, which are applied to the client's oldest orders first.
- A bounced cheque or traite no longer counts as paid, so the debt comes back automatically.
- Pending cheques and traites count as paid but are shown separately until cashed.
- Stock = stock movements − ordered units (cancelled orders excluded) + returns marked "remettre en stock".

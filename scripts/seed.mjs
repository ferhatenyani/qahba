// Demo data for local testing. Refuses to run if clients already exist.
// Usage: npm run seed   (stop `npm run dev` first when using the local database)
import path from "node:path";

const url = process.env.DATABASE_URL;
let q, close;
if (url) {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  q = (text, params = []) => sql.query(text, params);
  close = async () => {};
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const fs = await import("node:fs");
  fs.mkdirSync(path.join(process.cwd(), ".data"), { recursive: true });
  const client = new PGlite(path.join(process.cwd(), ".data", "pglite"));
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  q = async (text, params = []) => (await client.query(text, params)).rows;
  close = () => client.close();
}

const existing = await q("select count(*)::int as n from clients");
if (existing[0].n > 0) {
  console.log("Des clients existent déjà : rien n'a été ajouté.");
  await close();
  process.exit(0);
}

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const iso = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const daysAgo = (n) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  return iso(d);
};

const names = [
  ["Supérette Amine", "Blida"], ["Superette El Baraka", "Boufarik"], ["Alimentation Générale Karim", "Alger"],
  ["Uno Bab Ezzouar", "Alger"], ["Mini-market Nour", "Tipaza"], ["Épicerie Fatma", "Médéa"],
  ["Hypermarché El Djazair", "Blida"], ["Supermarché Ennour", "Koléa"], ["Boutique Hamid", "Chéraga"],
  ["Superette Les Oliviers", "Douéra"], ["Magasin Sidi Yahia", "Hydra"], ["Alimentation Rachid", "Bouïnan"],
];
const details = ["20 cartons lave-sol", "10 cartons shampoing, 5 javel", "Lave-vaisselle 1L x 48", "Assortiment ménage", "Savon liquide 5L x 12", "Désodorisant x 60", "Javel 2L x 36", "Gel WC x 24"];
const methods = ["especes", "especes", "especes", "cheque", "virement"];

let orderNo = 0;
for (const [name, city] of names) {
  const phone = `05${int(50, 79)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)}`;
  const [{ id: clientId }] = await q(
    "insert into clients (name, city, phone, created_at) values ($1, $2, $3, $4) returning id",
    [name, city, phone, `${daysAgo(int(120, 200))}T09:00:00Z`],
  );
  const n = int(2, 8);
  for (let i = 0; i < n; i++) {
    const age = int(0, 150);
    const date = daysAgo(age);
    const total = int(8, 120) * 500;
    orderNo++;
    const [{ id: orderId }] = await q(
      "insert into orders (number, client_id, date, total, notes, created_at) values ($1, $2, $3, $4, $5, $6) returning id",
      [`CMD-${date.slice(0, 4)}-${String(orderNo).padStart(4, "0")}`, clientId, date, total, pick(details), `${date}T${String(int(8, 17)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00Z`],
    );
    // Older orders are more often paid; some stay unpaid or partly paid.
    const r = rnd();
    const paidShare = age > 45 ? (r < 0.6 ? 1 : r < 0.8 ? 0.5 : 0) : r < 0.35 ? 1 : r < 0.7 ? 0.4 : 0;
    let left = Math.round((total * paidShare) / 100) * 100;
    let k = 0;
    while (left > 0 && k < 3) {
      const part = k === 2 || rnd() < 0.5 ? left : Math.round(left / 2 / 100) * 100;
      const pDate = daysAgo(Math.max(0, age - int(0, 25) - k * 7));
      await q(
        "insert into payments (client_id, order_id, date, amount, method, created_at) values ($1, $2, $3, $4, $5, $6)",
        [clientId, orderId, pDate, part, pick(methods), `${pDate}T${String(int(8, 18)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00Z`],
      );
      left -= part;
      k++;
    }
  }
}
await q(
  "insert into settings (key, value) values ('company', $1) on conflict (key) do nothing",
  [JSON.stringify({ name: "Qehba Distribution", phone: "0550 12 34 56", address: "Blida" })],
);
console.log(`Données de démo ajoutées : ${names.length} clients, ${orderNo} commandes.`);
await close();

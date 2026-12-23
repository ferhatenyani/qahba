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
const addDays = (s, n) => {
  const d = new Date(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

await q(
  `insert into settings (key, value) values ('company', $1), ('defaultTermsDays', '30'), ('defaultCommission', '3') on conflict (key) do nothing`,
  [JSON.stringify({ name: "Distribution Démo", owner: "Commercial", phone: "0550 00 00 00", email: "", address: "Blida", rc: "", nif: "" })],
);

const products = [
  ["LS-1L-CIT", "Lave-sol citron", "Lave-sol", "1 L", 12, 180, 140, 40],
  ["LS-1L-PIN", "Lave-sol pin", "Lave-sol", "1 L", 12, 180, 140, 40],
  ["LS-5L", "Lave-sol professionnel", "Lave-sol", "5 L", 4, 760, 600, 12],
  ["JV-1L", "Eau de javel", "Javel", "1 L", 12, 95, 70, 60],
  ["JV-2L", "Eau de javel", "Javel", "2 L", 6, 170, 125, 30],
  ["SH-400", "Shampoing doux", "Shampoing", "400 ml", 12, 260, 190, 36],
  ["SH-750", "Shampoing familial", "Shampoing", "750 ml", 12, 390, 290, 24],
  ["LV-1L", "Liquide vaisselle citron", "Vaisselle", "1 L", 12, 150, 110, 48],
  ["DP-1K", "Détergent poudre", "Lessive", "1 kg", 10, 320, 245, 30],
  ["AS-1L", "Assouplissant lavande", "Lessive", "1 L", 12, 210, 160, 24],
  ["NV-500", "Nettoyant vitres", "Entretien", "500 ml", 12, 175, 120, 24],
  ["WC-750", "Gel WC", "Entretien", "750 ml", 12, 230, 170, 24],
];
const productRows = [];
for (const [ref, name, cat, unit, per, price, cost, low] of products) {
  const [r] = await q(
    `insert into products (ref, name, category, unit_label, units_per_carton, unit_price, cost_price, low_stock_units) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [ref, `${name} ${unit}`, cat, unit, per, price, cost, low],
  );
  productRows.push({ id: r.id, name: `${name} ${unit}`, per, price });
  await q(`insert into stock_movements (product_id, date, units, note) values ($1,$2,$3,'Stock initial')`, [r.id, daysAgo(190), per * int(120, 220)]);
  await q(`insert into stock_movements (product_id, date, units, note) values ($1,$2,$3,'Réception usine')`, [r.id, daysAgo(60), per * int(10, 40)]);
}

const places = [
  ["Blida", "Blida"], ["Boufarik", "Blida"], ["Ouled Yaïch", "Blida"], ["Bab Ezzouar", "Alger"], ["Chéraga", "Alger"],
  ["Rouiba", "Alger"], ["Boumerdès", "Boumerdès"], ["Tipaza", "Tipaza"], ["Koléa", "Tipaza"],
];
const names = [
  "Supérette El Baraka", "Mini-market Ennour", "Supérette Les Oliviers", "Hypermarché Atlas", "Magasin Essalam",
  "Alimentation Benyoucef", "Supermarché El Feth", "Supérette La Colline", "Market Ezzahra", "Supérette du Centre",
  "Hyper Rayane", "Supérette El Wiam", "Magasin Tassili", "Supermarché Les Jasmins",
];
const clients = [];
for (const [i, name] of names.entries()) {
  const [city, wilaya] = places[i % places.length];
  const tags = [];
  if (i % 4 === 0) tags.push("grossiste");
  if (i % 3 === 1) tags.push("fidèle");
  if (i % 5 === 2) tags.push("à relancer");
  const [r] = await q(
    `insert into clients (name, chain, city, wilaya, address, phone, tags, credit_limit, payment_terms_days, discount_pct) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [
      name,
      i % 4 === 3 ? "Groupe Atlas" : "Indépendant",
      city,
      wilaya,
      `${int(1, 120)} rue ${pick(["des Martyrs", "Larbi Ben M'hidi", "Didouche Mourad", "du 1er Novembre", "Emir Abdelkader"])}`,
      `05${int(50, 79)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)}`,
      tags,
      i % 3 === 0 ? int(4, 12) * 50000 : null,
      pick([15, 30, 30, 45, 60]),
      i % 4 === 0 ? 3 : 0,
    ],
  );
  clients.push({ id: r.id, name, discount: i % 4 === 0 ? 3 : 0 });
  await q(`insert into contacts (client_id, name, role, phone, is_primary) values ($1,$2,'Gérant',$3,true)`, [
    r.id,
    pick(["M. Benali", "M. Haddad", "Mme Saidi", "M. Boudiaf", "M. Kaci", "Mme Ferhat", "M. Rahmani"]),
    `06${int(60, 99)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)}`,
  ]);
}

// Orders over ~6 months
let seq = 0;
let bl = 0;
const orders = [];
for (let n = 0; n < 64; n++) {
  const c = pick(clients);
  const age = int(0, 175);
  const date = daysAgo(age);
  const lines = [];
  const count = int(2, 5);
  const used = new Set();
  for (let k = 0; k < count; k++) {
    const p = pick(productRows);
    if (used.has(p.id)) continue;
    used.add(p.id);
    const units = p.per * int(2, 12) + (rnd() < 0.2 ? int(1, p.per - 1) : 0);
    const disc = c.discount;
    lines.push({ p, units, price: p.price, disc, total: Math.round(units * p.price * (1 - disc / 100) * 100) / 100 });
  }
  const total = Math.round(lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const year = Number(date.slice(0, 4));
  seq++;
  const number = `CMD-${year}-${String(seq).padStart(4, "0")}`;
  const delivered = age > 3 || rnd() < 0.4;
  const status = n === 5 ? "annulee" : delivered ? "livree" : "a_livrer";
  const deliveryNumber = delivered && status !== "annulee" ? `BL-${year}-${String(++bl).padStart(4, "0")}` : null;
  const due = addDays(date, pick([15, 30, 30, 45, 60]));
  const [r] = await q(
    `insert into orders (number, client_id, date, due_date, status, delivery_number, delivered_at, total) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [number, c.id, date, due, status, deliveryNumber, delivered ? addDays(date, 1) : null, total],
  );
  for (const l of lines) {
    await q(
      `insert into order_items (order_id, product_id, product_name, units_per_carton, units, unit_price, discount_pct, line_total) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [r.id, l.p.id, l.p.name, l.p.per, l.units, l.price, l.disc, l.total],
    );
  }
  orders.push({ id: r.id, clientId: c.id, date, total, age, status });
}
await q(`insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = $2`, [`seq:CMD:${today.getFullYear()}`, String(seq)]);
await q(`insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = $2`, [`seq:BL:${today.getFullYear()}`, String(bl)]);

// Payments: older orders mostly paid, recent ones less
for (const o of orders) {
  if (o.status === "annulee") continue;
  const r = rnd();
  const paidShare = o.age > 90 ? (r < 0.8 ? 1 : 0.5) : o.age > 30 ? (r < 0.5 ? 1 : r < 0.8 ? 0.4 : 0) : r < 0.25 ? 1 : 0;
  if (!paidShare) continue;
  const amount = Math.round(o.total * paidShare);
  const method = pick(["especes", "especes", "cheque", "virement", "traite"]);
  const deferred = method === "cheque" || method === "traite";
  const payDate = addDays(o.date, int(3, 40));
  if (payDate > iso(today)) continue;
  const dueDate = deferred ? addDays(payDate, pick([0, 15, 30, 45])) : null;
  const status = deferred ? (dueDate < daysAgo(5) ? (rnd() < 0.08 ? "rejete" : "encaisse") : "en_attente") : "encaisse";
  await q(
    `insert into payments (client_id, order_id, date, amount, method, status, reference, bank, due_date) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [o.clientId, rnd() < 0.6 ? o.id : null, payDate, amount, method, status, deferred ? String(int(1000000, 9999999)) : null, deferred ? pick(["BNA", "CPA", "BADR", "BEA"]) : null, dueDate],
  );
}

// Credit notes
const o1 = orders.find((o) => o.status === "livree");
await q(`insert into credit_notes (number, client_id, order_id, date, reason, lines, restock, amount) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [
  `AV-${today.getFullYear()}-0001`,
  o1.clientId,
  o1.id,
  addDays(o1.date, 5),
  "Produit endommagé",
  JSON.stringify([{ productId: productRows[0].id, productName: productRows[0].name, units: 6, unitPrice: productRows[0].price }]),
  false,
  6 * productRows[0].price,
]);
await q(`insert into settings (key, value) values ($1, '1') on conflict (key) do nothing`, [`seq:AV:${today.getFullYear()}`]);

// Visits around this week
for (let i = -6; i <= 6; i++) {
  const n = int(0, 3);
  for (let k = 0; k < n; k++) {
    const c = pick(clients);
    const date = addDays(iso(today), i);
    await q(`insert into visits (client_id, date, status, notes) values ($1,$2,$3,$4)`, [c.id, date, i < 0 ? (rnd() < 0.85 ? "faite" : "prevue") : "prevue", rnd() < 0.3 ? "Présenter la nouvelle gamme" : null]);
  }
}

// Expenses
const cats = [["Carburant", 2500, 6000], ["Péage & parking", 200, 600], ["Repas", 400, 1200], ["Téléphone", 1000, 2000], ["Entretien véhicule", 3000, 15000]];
for (let i = 0; i < 28; i++) {
  const [cat, a, b] = pick(cats);
  await q(`insert into expenses (date, category, amount, description) values ($1,$2,$3,$4)`, [daysAgo(int(0, 170)), cat, int(a, b), cat === "Carburant" ? "Plein tournée" : null]);
}

// Targets
for (let i = 0; i < 4; i++) {
  const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
  await q(`insert into targets (month, amount) values ($1,$2) on conflict do nothing`, [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, 450000]);
}

console.log(`Données de démonstration ajoutées : ${clients.length} clients, ${productRows.length} produits, ${orders.length} commandes.`);
await close();

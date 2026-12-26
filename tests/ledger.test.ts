// Run with: npm test   (Node's built-in test runner, TypeScript stripped natively)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLedger, splitPayment, type RawData } from "../src/lib/ledger.ts";
import { aging, computeStats } from "../src/lib/stats.ts";
import { addMonths } from "../src/lib/dates.ts";

const TODAY = "2026-12-25";
const c = (id: number, name: string, createdAt = "2026-01-01T10:00:00Z") => ({ id, name, phone: null, city: null, address: null, notes: null, createdAt });
const o = (id: number, clientId: number, date: string, total: number) => ({ id, number: `CMD-${id}`, clientId, date, total, notes: null, createdAt: `${date}T09:00:00Z` });
const p = (id: number, clientId: number, orderId: number | null, date: string, amount: number, method = "especes") => ({ id, clientId, orderId, date, amount, method, notes: null, createdAt: `${date}T12:00:00Z` });

test("addMonths clamps to the end of shorter months", () => {
  assert.equal(addMonths("2026-03-31", -1), "2026-02-28");
  assert.equal(addMonths("2026-12-25", -1), "2026-11-25");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-15");
});

test("partial payments on one order, with history", () => {
  const raw: RawData = {
    clients: [c(1, "Supérette Amine")],
    orders: [o(1, 1, "2026-12-20", 10000)],
    payments: [p(1, 1, 1, "2026-12-20", 3000), p(2, 1, 1, "2026-12-22", 2500, "cheque")],
  };
  const L = buildLedger(raw, TODAY);
  const ord = L.orderById.get(1)!;
  assert.equal(ord.paid, 5500);
  assert.equal(ord.balance, 4500);
  assert.equal(ord.status, "partielle");
  assert.deepEqual(ord.allocations.map((a) => a.paymentId), [1, 2]);
  assert.equal(L.clientById.get(1)!.balance, 4500);
  assert.equal(L.totals.debt, 4500);
});

test("a client can have several unpaid orders; old ones move to anciennes créances", () => {
  const raw: RawData = {
    clients: [c(1, "A")],
    orders: [o(1, 1, "2026-10-01", 8000), o(2, 1, "2026-11-25", 2000), o(3, 1, "2026-11-24", 1000), o(4, 1, "2026-12-24", 5000)],
    payments: [p(1, 1, 1, "2026-10-10", 3000)],
  };
  const L = buildLedger(raw, TODAY);
  assert.equal(L.oldCutoff, "2026-11-25");
  assert.equal(L.orderById.get(1)!.status, "ancienne");
  assert.equal(L.orderById.get(3)!.status, "ancienne"); // one day older than one month
  assert.equal(L.orderById.get(2)!.status, "impayee"); // exactly one month: not older than a month
  assert.equal(L.orderById.get(4)!.status, "impayee");
  const cl = L.clientById.get(1)!;
  assert.equal(cl.oldDebt, 5000 + 1000);
  assert.equal(cl.currentDebt, 2000 + 5000);
  assert.equal(cl.balance, cl.oldDebt + cl.currentDebt);
  assert.equal(L.totals.oldOrders, 2);
  assert.equal(L.totals.openOrders, 2);
});

test("fully paid old orders are not anciennes créances", () => {
  const L = buildLedger({ clients: [c(1, "A")], orders: [o(1, 1, "2025-01-01", 500)], payments: [p(1, 1, 1, "2025-02-01", 500)] }, TODAY);
  assert.equal(L.orderById.get(1)!.status, "payee");
  assert.equal(L.totals.oldDebt, 0);
});

test("money not needed by its order pays the oldest orders, then becomes an advance", () => {
  const raw: RawData = {
    clients: [c(1, "A")],
    orders: [o(1, 1, "2026-12-01", 1000), o(2, 1, "2026-12-10", 2000)],
    // Order 2 was lowered to 2000 after a 2600 payment; plus a legacy payment without order.
    payments: [p(1, 1, 2, "2026-12-11", 2600), p(2, 1, null, "2026-12-12", 700)],
  };
  const L = buildLedger(raw, TODAY);
  assert.equal(L.orderById.get(2)!.paid, 2000);
  assert.equal(L.orderById.get(1)!.paid, 1000); // 600 overflow + 400 of the legacy payment
  const cl = L.clientById.get(1)!;
  assert.equal(cl.credit, 300);
  assert.equal(cl.balance, -300);
  assert.equal(L.totals.debt, 0);
  assert.equal(L.totals.credit, 300);
});

test("decimals stay exact", () => {
  const L = buildLedger({ clients: [c(1, "A")], orders: [o(1, 1, "2026-12-01", 0.3)], payments: [p(1, 1, 1, "2026-12-01", 0.1), p(2, 1, 1, "2026-12-02", 0.2)] }, TODAY);
  assert.equal(L.orderById.get(1)!.balance, 0);
  assert.equal(L.orderById.get(1)!.status, "payee");
});

test("splitPayment pays oldest first and reports the rest", () => {
  const split = splitPayment(
    [
      { id: 2, date: "2026-12-10", balance: 2000 },
      { id: 1, date: "2026-12-01", balance: 1000 },
      { id: 3, date: "2026-12-12", balance: 0 },
    ],
    2500,
  );
  assert.deepEqual(split.parts, [
    { orderId: 1, amount: 1000, settles: true },
    { orderId: 2, amount: 1500, settles: false },
  ]);
  assert.equal(split.left, 0);
  assert.equal(splitPayment([{ id: 1, date: "2026-12-01", balance: 100 }], 150).left, 50);
});

test("period statistics match the ledger", () => {
  const raw: RawData = {
    clients: [c(1, "A", "2026-12-02T10:00:00Z"), c(2, "B", "2026-06-01T10:00:00Z")],
    orders: [o(1, 1, "2026-12-03", 10000), o(2, 2, "2026-12-05", 4000), o(3, 2, "2026-11-10", 6000)],
    payments: [p(1, 1, 1, "2026-12-04", 4000), p(2, 2, 3, "2026-12-06", 6000, "virement"), p(3, 2, 2, "2026-12-07", 1000)],
  };
  const L = buildLedger(raw, TODAY);
  const s = computeStats(L, { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(s.ordered, 14000);
  assert.equal(s.orderCount, 2);
  assert.equal(s.averageOrder, 7000);
  assert.equal(s.collected, 11000); // includes payment for November's order
  assert.equal(s.periodOrdersPaid, 5000);
  assert.equal(s.periodOrdersOwed, 9000);
  assert.equal(Math.round(s.recoveryRate), 36);
  assert.equal(s.activeClients, 2);
  assert.equal(s.newClients, 1);
  assert.equal(s.granularity, "day");
  assert.equal(s.series.length, 31);
  assert.equal(s.series.reduce((n, b) => n + b.ordered, 0), s.ordered);
  assert.equal(s.series.reduce((n, b) => n + b.collected, 0), s.collected);
  assert.deepEqual(s.byMethod.map((m) => m.method), ["virement", "especes"]);
  assert.equal(s.topClients[0].name, "A");
});

test("aging buckets add up to the total debt", () => {
  const raw: RawData = {
    clients: [c(1, "A")],
    orders: [o(1, 1, "2026-12-20", 100), o(2, 1, "2026-11-01", 200), o(3, 1, "2026-10-01", 300), o(4, 1, "2026-01-01", 400)],
    payments: [],
  };
  const L = buildLedger(raw, TODAY);
  const a = aging(L);
  assert.deepEqual(a.map((b) => b.amount), [100, 200, 300, 400]);
  assert.equal(a[0].amount, L.totals.currentDebt);
  assert.equal(a.slice(1).reduce((n, b) => n + b.amount, 0), L.totals.oldDebt);
});

test("monthly series covers a whole year", () => {
  const L = buildLedger({ clients: [c(1, "A")], orders: [o(1, 1, "2026-03-15", 100)], payments: [] }, TODAY);
  const s = computeStats(L, { from: "2026-01-01", to: "2026-12-31" });
  assert.equal(s.granularity, "month");
  assert.equal(s.series.length, 12);
  assert.equal(s.series[2].ordered, 100);
});

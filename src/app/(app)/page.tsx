import { getAlerts, getLedger, getTargets } from "@/server/data";
import { addDays, round2 } from "@/lib/format";
import { DashboardView, type DashboardData } from "@/components/views/dashboard-view";

export default async function DashboardPage() {
  const [L, alerts, targets] = await Promise.all([getLedger(), getAlerts(), getTargets()]);
  const today = L.today;
  const month = today.slice(0, 7);
  const live = L.orders.filter((o) => o.status !== "annulee");

  const months: string[] = [];
  const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1);
  for (let i = 5; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
  }
  const counted = L.payments.filter((p) => p.status !== "rejete");

  const data: DashboardData = {
    today,
    receivable: round2(L.clients.reduce((n, c) => n + Math.max(0, c.balance), 0)),
    overdue: round2(L.clients.reduce((n, c) => n + c.overdue, 0)),
    debtors: L.clients.filter((c) => c.balance > 0.005).length,
    salesMonth: round2(live.filter((o) => o.date.startsWith(month)).reduce((n, o) => n + o.total, 0)),
    collectedMonth: round2(counted.filter((p) => p.date.startsWith(month)).reduce((n, p) => n + p.amount, 0)),
    commissionMonth: round2(live.filter((o) => o.date.startsWith(month)).reduce((n, o) => n + o.commission, 0)),
    ordersMonth: live.filter((o) => o.date.startsWith(month)).length,
    target: targets.find((t) => t.month === month)?.amount ?? null,
    chart: months.map((m) => ({
      month: m,
      sales: round2(live.filter((o) => o.date.startsWith(m)).reduce((n, o) => n + o.total, 0)),
      collected: round2(counted.filter((p) => p.date.startsWith(m)).reduce((n, p) => n + p.amount, 0)),
    })),
    topDebtors: [...L.clients]
      .filter((c) => c.balance > 0.005)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 6)
      .map((c) => ({ id: c.id, name: c.name, city: c.city, balance: c.balance, overdue: c.overdue, days: c.maxOverdueDays, phone: c.phone })),
    visitsToday: alerts.visitsToday.map((v) => ({ id: v.id, clientId: v.clientId, clientName: v.clientName, city: v.clientCity, balance: v.clientBalance, notes: v.notes })),
    visitsUpcoming: L.visits.filter((v) => v.status === "prevue" && v.date > today && v.date <= addDays(today, 6)).length,
    overdueOrders: alerts.overdueOrders
      .sort((a, b) => b.overdueDays - a.overdueDays)
      .slice(0, 8)
      .map((o) => ({ id: o.id, number: o.number, clientName: o.clientName, balance: o.balance, days: o.overdueDays })),
    cheques: alerts.cheques.map((p) => ({ id: p.id, clientName: p.clientName, amount: p.amount, method: p.method, reference: p.reference, dueDate: p.dueDate! })),
    dueSoon: alerts.dueSoonOrders.map((o) => ({ id: o.id, number: o.number, clientName: o.clientName, balance: o.balance, dueDate: o.dueDate! })),
    toDeliver: live.filter((o) => o.status === "a_livrer" || o.status === "partielle").length,
    lowStock: alerts.lowStock.map((p) => ({ id: p.id, name: p.name, stock: p.stock, unitsPerCarton: p.unitsPerCarton })),
    recent: L.orders.slice(0, 6).map((o) => ({ id: o.id, number: o.number, clientName: o.clientName, date: o.date, total: o.total, balance: o.balance, payState: o.payState })),
    empty: L.clients.length === 0 && L.products.length === 0,
  };
  return <DashboardView data={data} />;
}

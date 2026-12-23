import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { daysBetween, round2 } from "@/lib/format";
import { DebtsView, type DebtRow } from "@/components/views/debts-view";

export const metadata: Metadata = { title: "Créances" };

export default async function DebtsPage() {
  const L = await getLedger();
  const lastPayment = new Map<number, string>();
  for (const p of L.payments) {
    if (p.status === "rejete") continue;
    const cur = lastPayment.get(p.clientId);
    if (!cur || p.date > cur) lastPayment.set(p.clientId, p.date);
  }
  const rows: DebtRow[] = L.clients
    .filter((c) => c.balance > 0.005)
    .map((c) => {
      const b = { notDue: 0, b30: 0, b60: 0, b90: 0, b90p: 0 };
      for (const o of L.orders) {
        if (o.clientId !== c.id || o.balance <= 0.005) continue;
        const days = daysBetween(o.dueDate ?? o.date, L.today);
        if (days <= 0) b.notDue += o.balance;
        else if (days <= 30) b.b30 += o.balance;
        else if (days <= 60) b.b60 += o.balance;
        else if (days <= 90) b.b90 += o.balance;
        else b.b90p += o.balance;
      }
      return {
        id: c.id,
        name: c.name,
        city: c.city,
        wilaya: c.wilaya,
        phone: c.phone,
        tags: c.tags,
        custom: c.custom,
        balance: c.balance,
        notDue: round2(b.notDue),
        b30: round2(b.b30),
        b60: round2(b.b60),
        b90: round2(b.b90),
        b90p: round2(b.b90p),
        maxDays: c.maxOverdueDays,
        pendingCheques: c.pendingCheques,
        lastPayment: lastPayment.get(c.id) ?? null,
        creditLimit: c.creditLimit,
      };
    });
  return <DebtsView rows={rows} />;
}

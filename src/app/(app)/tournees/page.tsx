import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { addDays } from "@/lib/format";
import { VisitsView } from "@/components/views/visits-view";

export const metadata: Metadata = { title: "Tournées" };

export default async function VisitsPage() {
  const L = await getLedger();
  const cutoff = addDays(L.today, -30);
  const suggestions = L.clients
    .filter((c) => !c.nextVisitDate && (c.balance > 0.005 || !c.lastVisitDate || c.lastVisitDate < cutoff))
    .map((c) => ({
      id: c.id,
      name: c.name,
      city: c.city,
      wilaya: c.wilaya,
      balance: c.balance,
      overdue: c.overdue,
      lastVisitDate: c.lastVisitDate,
      lastOrderDate: c.lastOrderDate,
    }))
    .sort((a, b) => b.overdue - a.overdue || b.balance - a.balance)
    .slice(0, 40);
  return <VisitsView visits={L.visits} suggestions={suggestions} />;
}

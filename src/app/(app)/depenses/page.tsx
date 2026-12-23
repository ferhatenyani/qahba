import type { Metadata } from "next";
import { getExpenses } from "@/server/data";
import { ExpensesView } from "@/components/views/expenses-view";

export const metadata: Metadata = { title: "Dépenses" };

export default async function ExpensesPage() {
  const rows = await getExpenses();
  return <ExpensesView rows={rows} />;
}

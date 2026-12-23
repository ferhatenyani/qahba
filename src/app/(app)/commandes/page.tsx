import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { OrdersView } from "@/components/views/orders-view";

export const metadata: Metadata = { title: "Commandes" };

export default async function OrdersPage() {
  const L = await getLedger();
  return <OrdersView rows={L.orders} />;
}

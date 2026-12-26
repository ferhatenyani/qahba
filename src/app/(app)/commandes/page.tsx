import type { Metadata } from "next";
import { OrdersView } from "@/components/views/orders";

export const metadata: Metadata = { title: "Commandes" };

export default function OrdersPage() {
  return <OrdersView />;
}

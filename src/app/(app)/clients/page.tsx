import type { Metadata } from "next";
import { ClientsView } from "@/components/views/clients";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage() {
  return <ClientsView />;
}

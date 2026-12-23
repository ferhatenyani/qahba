import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { ClientsView } from "@/components/views/clients-view";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage() {
  const L = await getLedger();
  return <ClientsView rows={L.clients} />;
}

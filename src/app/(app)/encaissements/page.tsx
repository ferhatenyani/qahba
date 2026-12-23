import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { PaymentsView } from "@/components/views/payments-view";

export const metadata: Metadata = { title: "Encaissements" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const [L, sp] = await Promise.all([getLedger(), searchParams]);
  const tab = sp.vue === "cheques" || sp.vue === "credits" ? sp.vue : "payments";
  return <PaymentsView payments={L.payments} credits={L.credits} initialTab={tab} />;
}

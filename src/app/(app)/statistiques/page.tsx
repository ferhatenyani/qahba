import type { Metadata } from "next";
import { StatsView } from "@/components/views/stats";

export const metadata: Metadata = { title: "Statistiques" };

export default function StatsPage() {
  return <StatsView />;
}

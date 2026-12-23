import type { Metadata } from "next";
import { getLedger } from "@/server/data";
import { ProductsView } from "@/components/views/products-view";

export const metadata: Metadata = { title: "Produits et stock" };

export default async function ProductsPage() {
  const L = await getLedger();
  return <ProductsView rows={L.products} />;
}

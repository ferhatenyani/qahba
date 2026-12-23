"use client";

import * as React from "react";
import { Eye, EyeOff, Package, Plus } from "lucide-react";
import { Badge, Button, Empty, cn } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { setProductsActive } from "@/server/actions";
import { money, qty } from "@/lib/format";
import type { ProductRow } from "@/lib/types";

export function ProductsView({ rows }: { rows: ProductRow[] }) {
  const { open, mutated } = useApp();
  const low = rows.filter((r) => r.low).length;
  const stockValue = rows.reduce((n, r) => n + Math.max(0, r.stock) * (r.costPrice ?? r.unitPrice), 0);

  const columns = React.useMemo<Column<ProductRow>[]>(
    () => [
      { id: "name", header: "Produit", type: "text", value: (r) => r.name, width: 230, mobile: "title" },
      { id: "ref", header: "Réf.", type: "text", value: (r) => r.ref, width: 110, mobile: "subtitle" },
      { id: "category", header: "Catégorie", type: "enum", value: (r) => r.category, width: 140, mobile: "subtitle" },
      { id: "unitLabel", header: "Contenance", type: "text", value: (r) => r.unitLabel, width: 110 },
      {
        id: "stock",
        header: "Stock",
        type: "number",
        value: (r) => r.stock,
        cell: (r) => <span className={cn("tnum font-medium", r.stock < 0 ? "text-debt" : r.low ? "text-due" : "")}>{qty(r.stock, r.unitsPerCarton)}</span>,
        width: 130,
        mobile: "amount",
      },
      { id: "unitPrice", header: "Prix unitaire", type: "money", value: (r) => r.unitPrice, width: 130 },
      { id: "cartonPrice", header: "Prix carton", type: "money", value: (r) => r.cartonPrice, width: 130 },
      { id: "unitsPerCarton", header: "U / carton", type: "number", value: (r) => r.unitsPerCarton, width: 100 },
      { id: "soldUnits30", header: "Vendu 30 j", type: "number", value: (r) => r.soldUnits30, cell: (r) => <span className="tnum">{qty(r.soldUnits30, r.unitsPerCarton)}</span>, width: 120 },
      { id: "sales30", header: "CA 30 j", type: "money", value: (r) => r.sales30, width: 130, total: true },
      {
        id: "state",
        header: "État",
        type: "enum",
        value: (r) => (!r.active ? "inactive" : r.stock <= 0 ? "out" : r.low ? "low" : "ok"),
        options: [
          { value: "ok", label: "En stock", tone: "paid" },
          { value: "low", label: "Stock bas", tone: "due" },
          { value: "out", label: "Rupture", tone: "debt" },
          { value: "inactive", label: "Désactivé", tone: "neutral" },
        ],
        width: 120,
        mobile: "badge",
      },
      { id: "costPrice", header: "Prix d'achat", type: "money", value: (r) => r.costPrice, width: 120, hidden: true },
      { id: "commissionRate", header: "Commission %", type: "number", value: (r) => r.commissionRate, width: 120, hidden: true },
      { id: "lowStockUnits", header: "Seuil d'alerte", type: "number", value: (r) => r.lowStockUnits || null, width: 120, hidden: true },
    ],
    [],
  );

  const presets = React.useMemo<Preset<ProductRow>[]>(
    () => [
      { id: "low", label: "Stock bas", test: (r) => r.low },
      { id: "out", label: "Rupture", test: (r) => r.active && r.stock <= 0 },
      { id: "inactive", label: "Désactivés", test: (r) => !r.active },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Produits et stock"
        description={
          <>
            {rows.length} produit{rows.length > 1 ? "s" : ""}, stock estimé à {money(stockValue)}
            {low ? (
              <>
                , <span className="font-medium text-due">{low} en stock bas</span>
              </>
            ) : null}
          </>
        }
        actions={
          <Button variant="primary" onClick={() => open(spec("product-form"))}>
            <Plus /> Nouveau produit
          </Button>
        }
      />
      <DataTable
        tableId="products"
        title="Produits"
        rows={rows}
        columns={columns}
        presets={presets}
        defaultSort={{ col: "name", dir: "asc" }}
        onOpen={(r) => open(spec("product", r.id))}
        entity="product"
        customEntity="product"
        searchPlaceholder="Nom, référence, catégorie…"
        rowClassName={(r) => (!r.active ? "opacity-55" : undefined)}
        preview={(r) => (
          <div className="flex flex-col gap-2">
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-[13px] text-muted">{[r.ref, r.category, r.unitLabel].filter(Boolean).join(", ")}</p>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] text-muted">Stock</span>
              <span className={cn("tnum font-semibold", r.low && "text-due")}>{qty(r.stock, r.unitsPerCarton)}</span>
            </div>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="text-muted">Prix</span>
              <span className="tnum">
                {money(r.unitPrice)} / u, {money(r.cartonPrice)} / ct
              </span>
            </div>
            {r.low ? <Badge tone="due">Sous le seuil de {r.lowStockUnits} u</Badge> : null}
          </div>
        )}
        bulk={(sel, clear) => (
          <>
            <BulkButton icon={<EyeOff />} label="Désactiver" onClick={async () => { if (report(await setProductsActive(sel.map((s) => s.id), false))) { mutated(); clear(); } }} />
            <BulkButton icon={<Eye />} label="Activer" onClick={async () => { if (report(await setProductsActive(sel.map((s) => s.id), true))) { mutated(); clear(); } }} />
          </>
        )}
        importer={{
          entity: "product",
          title: "Produits",
          fields: [
            { key: "name", label: "Nom", required: true, aliases: ["produit", "designation", "article"], example: "Lave-sol citron" },
            { key: "ref", label: "Référence", aliases: ["ref", "code"], example: "LS-1L-CIT" },
            { key: "category", label: "Catégorie", aliases: ["famille"], example: "Lave-sol" },
            { key: "unitLabel", label: "Contenance", aliases: ["format", "volume"], example: "1 L" },
            { key: "unitsPerCarton", label: "Unités par carton", aliases: ["colisage", "pcb"], example: 12 },
            { key: "unitPrice", label: "Prix unitaire", aliases: ["prix", "prix de vente", "pu"], example: 180 },
            { key: "costPrice", label: "Prix d'achat", aliases: ["cout"] },
            { key: "commissionRate", label: "Commission %", aliases: ["commission"] },
            { key: "lowStockUnits", label: "Seuil d'alerte", aliases: ["alerte"] },
            { key: "stock", label: "Stock (unités)", aliases: ["stock", "quantite"] },
          ],
        }}
        empty={<Empty icon={<Package />} title="Aucun produit" text="Ajoutez vos produits avec leur prix et le nombre d'unités par carton pour aller plus vite dans les commandes." action={<Button variant="primary" onClick={() => open(spec("product-form"))}><Plus /> Ajouter un produit</Button>} />}
      />
    </>
  );
}

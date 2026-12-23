"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog as RDialog } from "radix-ui";
import { ClipboardList, CornerDownLeft, FileText, Package, Search, Store } from "lucide-react";
import { cn } from "@/components/ui/core";
import { money, normalize } from "@/lib/format";
import { spec, useApp } from "./provider";

type Item = { id: string; group: string; label: string; sub?: string; right?: React.ReactNode; icon: React.ReactNode; run: () => void; keywords?: string };

export function CommandPalette({ open, onOpenChange, onNew }: { open: boolean; onOpenChange: (v: boolean) => void; onNew: (s: string) => void }) {
  const { lookups, open: openDrawer } = useApp();
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const done = (fn: () => void) => () => {
    onOpenChange(false);
    setTimeout(fn, 10);
  };

  const items = React.useMemo<Item[]>(() => {
    const nq = normalize(q);
    const actions: Item[] = [
      { id: "a-order", group: "Actions", label: "Nouvelle commande", icon: <ClipboardList />, run: done(() => onNew(spec("order-form"))), keywords: "creer ajouter commande bon" },
      { id: "a-pay", group: "Actions", label: "Nouveau versement", icon: <FileText />, run: done(() => onNew(spec("payment-form"))), keywords: "encaisser paiement cheque traite argent" },
      { id: "a-client", group: "Actions", label: "Nouveau client", icon: <Store />, run: done(() => onNew(spec("client-form"))), keywords: "magasin ajouter" },
      { id: "a-visit", group: "Actions", label: "Planifier une visite", icon: <FileText />, run: done(() => onNew(spec("visit-form"))), keywords: "tournee visite" },
      { id: "a-credit", group: "Actions", label: "Nouvel avoir (retour)", icon: <FileText />, run: done(() => onNew(spec("credit-form"))), keywords: "retour avoir" },
      { id: "a-exp", group: "Actions", label: "Nouvelle dépense", icon: <FileText />, run: done(() => onNew(spec("expense-form"))), keywords: "depense frais carburant" },
    ];
    const pages: Item[] = [
      ["/", "Accueil"],
      ["/commandes", "Commandes"],
      ["/clients", "Clients"],
      ["/encaissements", "Encaissements"],
      ["/creances", "Créances"],
      ["/tournees", "Tournées"],
      ["/produits", "Produits & stock"],
      ["/depenses", "Dépenses"],
      ["/statistiques", "Statistiques"],
      ["/parametres", "Paramètres"],
    ].map(([href, label]) => ({ id: `p-${href}`, group: "Pages", label, icon: <CornerDownLeft />, run: done(() => router.push(href)) }));

    if (!nq) return [...actions.slice(0, 4), ...pages.slice(0, 6)];

    const match = (s: string) => normalize(s).includes(nq);
    const clients: Item[] = lookups.clients
      .filter((c) => match(`${c.name} ${c.city ?? ""} ${c.phone ?? ""}`))
      .slice(0, 8)
      .map((c) => ({
        id: `c-${c.id}`,
        group: "Clients",
        label: c.name,
        sub: [c.city, c.phone].filter(Boolean).join(", "),
        right: c.balance > 0.005 ? <span className="tnum font-medium text-debt">{money(c.balance)}</span> : null,
        icon: <Store />,
        run: done(() => openDrawer(spec("client", c.id))),
      }));
    const orders: Item[] = lookups.orders
      .filter((o) => match(`${o.number} ${o.clientName}`))
      .slice(0, 8)
      .map((o) => ({
        id: `o-${o.id}`,
        group: "Commandes",
        label: o.number,
        sub: o.clientName,
        right: <span className="tnum">{money(o.total)}</span>,
        icon: <ClipboardList />,
        run: done(() => openDrawer(spec("order", o.id))),
      }));
    const products: Item[] = lookups.products
      .filter((p) => match(`${p.name} ${p.ref ?? ""}`))
      .slice(0, 6)
      .map((p) => ({
        id: `pr-${p.id}`,
        group: "Produits",
        label: p.name,
        sub: p.ref ?? undefined,
        right: <span className="tnum text-muted">{money(p.unitPrice)}</span>,
        icon: <Package />,
        run: done(() => openDrawer(spec("product", p.id))),
      }));
    return [
      ...clients,
      ...orders,
      ...products,
      ...actions.filter((a) => match(`${a.label} ${a.keywords ?? ""}`)),
      ...pages.filter((p) => match(p.label)),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, lookups]);

  React.useEffect(() => setActive(0), [q]);
  React.useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  let lastGroup = "";
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="drawer-overlay fixed inset-0 z-[60]" />
        <RDialog.Content
          aria-describedby={undefined}
          className="dialog-panel fixed left-1/2 top-3 z-[60] w-[calc(100vw-24px)] max-w-[600px] -translate-x-1/2 overflow-hidden rounded-lg bg-bg shadow-elev outline-none md:top-[12vh]"
        >
          <RDialog.Title className="sr-only">Rechercher</RDialog.Title>
          <div className="flex items-center gap-3 border-b border-rule px-4">
            <Search className="size-[18px] shrink-0 text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Client, n° de commande, produit, action…"
              className="h-14 w-full bg-transparent text-base outline-none"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, items.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  items[active]?.run();
                }
              }}
            />
          </div>
          <div ref={listRef} className="max-h-[min(60dvh,440px)] overflow-y-auto p-1.5">
            {items.length === 0 ? <p className="px-3 py-10 text-center text-sm text-muted">Aucun résultat pour « {q} ».</p> : null}
            {items.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <React.Fragment key={it.id}>
                  {header ? <p className="px-2.5 pb-1 pt-2.5 text-[12px] font-medium text-faint">{header}</p> : null}
                  <button
                    type="button"
                    data-idx={i}
                    onMouseMove={() => setActive(i)}
                    onClick={it.run}
                    className={cn("flex w-full items-center gap-3 rounded-[6px] px-2.5 py-2 text-left", i === active && "bg-surface")}
                  >
                    <span className="flex text-muted [&_svg]:size-4">{it.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{it.label}</span>
                      {it.sub ? <span className="block truncate text-[12px] text-muted">{it.sub}</span> : null}
                    </span>
                    {it.right ? <span className="shrink-0 text-[13px]">{it.right}</span> : null}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

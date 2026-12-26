"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote, Ellipsis, FileText, MapPin, Pencil, Phone, Plus, Sheet, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { spec, useData, useSheets } from "@/components/app/provider";
import { OrderList, PaymentList } from "@/components/app/parts";
import { Button, Card, Empty, Segmented, Stat } from "@/components/ui/core";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { confirmAction } from "@/components/ui/confirm";
import { report, toast } from "@/components/ui/toast";
import { deleteClient, restoreClient } from "@/server/actions";
import { money, plural } from "@/lib/format";
import { EPS } from "@/lib/ledger";
import { exportStatementExcel, statementPdf } from "@/lib/export";

export function ClientView({ id }: { id: number }) {
  const { L, company } = useData();
  const { open } = useSheets();
  const router = useRouter();
  const [tab, setTab] = React.useState<"orders" | "payments">("orders");
  const [filter, setFilter] = React.useState<"all" | "open" | "paid">("all");
  const c = L.clientById.get(id);

  const orders = React.useMemo(() => L.orders.filter((o) => o.clientId === id), [L, id]);
  const payments = React.useMemo(() => L.payments.filter((p) => p.clientId === id), [L, id]);
  const shown = filter === "open" ? orders.filter((o) => o.balance > EPS) : filter === "paid" ? orders.filter((o) => o.balance <= EPS) : orders;

  if (!c) {
    return (
      <Page>
        <PageHeader title="Client introuvable" back={{ href: "/clients", label: "Clients" }} />
        <Card>
          <Empty title="Ce client n'existe plus" text="Il a peut-être été supprimé." />
        </Card>
      </Page>
    );
  }

  const debt = c.currentDebt + c.oldDebt;

  const remove = async () => {
    const ok = await confirmAction({
      title: `Supprimer ${c.name} ?`,
      text: c.orderCount ? `Ses ${plural(c.orderCount, "commande")} et ${plural(payments.length, "paiement")} seront aussi supprimés.` : "Ce client n'a aucune commande.",
      confirmLabel: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    const res = await deleteClient(c.id);
    if (res.ok) {
      const token = res.data!.token;
      router.push("/clients", { transitionTypes: ["nav"] });
      toast(res.message!, { action: { label: "Annuler", onClick: () => restoreClient(c.id, token).then((r) => report(r)) } });
    } else report(res);
  };

  const info = [
    c.phone ? (
      <a key="p" href={`tel:${c.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline">
        <Phone className="size-4" /> {c.phone}
      </a>
    ) : null,
    c.city || c.address ? (
      <span key="a" className="inline-flex items-center gap-1.5">
        <MapPin className="size-4" /> {[c.address, c.city].filter(Boolean).join(", ")}
      </span>
    ) : null,
  ].filter(Boolean);

  return (
    <Page>
      <PageHeader
        back={{ href: "/clients", label: "Clients" }}
        title={c.name}
        description={info.length ? <span className="flex flex-wrap items-center gap-x-4 gap-y-1">{info}</span> : undefined}
        actions={
          <>
            <Button className="hidden md:inline-flex" onClick={() => open(spec("order-form", "new", { client: c.id }))}>
              <Plus /> Nouvelle commande
            </Button>
            {debt > EPS ? (
              <Button variant="primary" className="hidden md:inline-flex" onClick={() => open(spec("pay", "new", { client: c.id }))}>
                <Banknote /> Encaisser
              </Button>
            ) : null}
            <Menu>
              <MenuTrigger asChild>
                <Button size="icon" aria-label="Plus d'actions">
                  <Ellipsis />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem icon={<Pencil />} onSelect={() => open(spec("client-form", c.id))}>
                  Modifier le client
                </MenuItem>
                <MenuItem icon={<FileText />} onSelect={() => statementPdf(c, orders, payments, company, L.today).catch(() => report({ ok: false, error: "Le PDF n'a pas pu être créé." }))}>
                  Relevé de compte (PDF)
                </MenuItem>
                <MenuItem icon={<Sheet />} onSelect={() => exportStatementExcel(c, orders, payments).catch(() => report({ ok: false, error: "L'export a échoué." }))}>
                  Relevé de compte (Excel)
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<Trash2 />} danger onSelect={remove}>
                  Supprimer le client
                </MenuItem>
              </MenuContent>
            </Menu>
          </>
        }
      />

      {/* Phone actions */}
      <div className="mb-5 grid grid-cols-2 gap-2 md:hidden">
        <Button size="lg" onClick={() => open(spec("order-form", "new", { client: c.id }))}>
          <Plus /> Commande
        </Button>
        <Button size="lg" variant="primary" disabled={debt <= EPS} onClick={() => open(spec("pay", "new", { client: c.id }))}>
          <Banknote /> Encaisser
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Card className="p-4">
          <Stat label="Total commandé" value={c.ordered} sub={plural(c.orderCount, "commande")} />
        </Card>
        <Card className="p-4">
          <Stat label="Total payé" value={c.paid} tone="paid" sub={plural(payments.length, "paiement")} />
        </Card>
        <Card className={c.oldDebt > EPS ? "col-span-2 border-debt/25 bg-debt-soft/40 p-4 md:col-span-1" : debt > EPS ? "col-span-2 border-due/25 bg-due-soft/40 p-4 md:col-span-1" : "col-span-2 p-4 md:col-span-1"}>
          <Stat
            label="Reste à payer"
            value={debt}
            tone={c.oldDebt > EPS ? "debt" : debt > EPS ? "due" : "paid"}
            sub={
              c.oldDebt > EPS ? (
                <span className="font-medium text-debt">dont {money(c.oldDebt)} d&apos;anciennes créances</span>
              ) : debt > EPS ? (
                `sur ${plural(c.openOrders, "commande")}`
              ) : c.credit > EPS ? (
                `Avance de ${money(c.credit)}`
              ) : (
                "Le client est à jour"
              )
            }
          />
        </Card>
      </div>

      {c.notes ? <p className="mb-6 whitespace-pre-wrap rounded-lg bg-surface px-4 py-3 text-[14px] text-ink-2">{c.notes}</p> : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "orders", label: "Commandes", count: orders.length },
            { value: "payments", label: "Paiements", count: payments.length },
          ]}
        />
        {tab === "orders" && orders.length ? (
          <Segmented
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Toutes" },
              { value: "open", label: "À payer" },
              { value: "paid", label: "Payées" },
            ]}
          />
        ) : null}
      </div>

      <div key={`${tab}${filter}`}>
        {tab === "orders" ? (
          <OrderList
            orders={shown}
            showClient={false}
            empty={
              <Card>
                <Empty
                  title={orders.length ? "Aucune commande ici" : "Aucune commande"}
                  text={orders.length ? undefined : "Les commandes de ce client apparaîtront ici."}
                  action={
                    orders.length ? undefined : (
                      <Button variant="primary" onClick={() => open(spec("order-form", "new", { client: c.id }))}>
                        <Plus /> Nouvelle commande
                      </Button>
                    )
                  }
                />
              </Card>
            }
          />
        ) : (
          <PaymentList
            payments={payments}
            showClient={false}
            empty={
              <Card>
                <Empty title="Aucun paiement" text="Les paiements de ce client apparaîtront ici, avec la date et l'heure." />
              </Card>
            }
          />
        )}
      </div>
    </Page>
  );
}

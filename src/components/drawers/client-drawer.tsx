"use client";

import * as React from "react";
import {
  Banknote,
  CalendarPlus,
  ClipboardList,
  FileText,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Repeat,
  Star,
  Trash2,
  Undo2,
} from "lucide-react";
import { Amount, Badge, Button, Empty, Field, Input, NumberInput, Progress, Switch, Tag, cn, toNumber } from "@/components/ui/core";
import { Dialog, Drawer, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { Combobox } from "@/components/ui/pickers";
import { report, toast } from "@/components/ui/toast";
import { spec, useApp, useDetail } from "@/components/app/provider";
import {
  deleteContact,
  getClientDetail,
  restore,
  saveContact,
  setClientPrice,
  softDelete,
  type ClientDetail,
} from "@/server/actions";
import { date as fmtDate, dateTime, money, relativeDays } from "@/lib/format";
import { labelOf, ORDER_STATUS, PAY_STATE, PAYMENT_METHODS, PAYMENT_STATUS, toneOf, VISIT_STATUS } from "@/lib/labels";
import { statementPdf } from "@/lib/pdf-docs";
import { displayCustom } from "@/components/table/custom-cell";
import type { DrawerProps } from "./host";
import { KV, ListRow, Loading, NotFound, SectionTitle, Tabs } from "./parts";

export function mapsLink(c: { mapsUrl: string | null; address: string | null; city: string | null; wilaya: string | null; name: string }) {
  if (c.mapsUrl) return c.mapsUrl;
  const q = [c.address, c.city, c.wilaya].filter(Boolean).join(", ");
  if (!q) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name}, ${q}`)}`;
}

export function ClientDrawer({ spec: sp, open, onClose }: DrawerProps) {
  const id = Number(sp.id);
  const { open: openDrawer, lookups, mutated, close } = useApp();
  const { data, loading } = useDetail(() => getClientDetail(id), [id]);
  const c = data?.client;

  const del = async () => {
    const res = await softDelete("client", [id]);
    if (res.ok) {
      close();
      mutated();
      toast("Client mis à la corbeille avec ses commandes et versements", {
        action: { label: "Annuler", onClick: async () => { report(await restore("client", [id], res.data!.at)); mutated(); } },
      });
    } else report(res);
  };

  const maps = c ? mapsLink(c) : null;

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      width="lg"
      title={c?.name ?? (loading ? "…" : "Client")}
      description={c ? [c.chain, c.city, c.wilaya].filter(Boolean).join(", ") || "Client" : null}
      header={
        c ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => openDrawer(spec("client-form", id))}>
              <Pencil />
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Plus d'actions">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem icon={<FileText />} onSelect={() => data && statementPdf(data, lookups.settings.company)}>
                  Relevé de compte (PDF)
                </MenuItem>
                <MenuItem icon={<CalendarPlus />} onSelect={() => openDrawer(spec("visit-form", "new", { client: id }))}>
                  Planifier une visite
                </MenuItem>
                <MenuItem icon={<Undo2 />} onSelect={() => openDrawer(spec("credit-form", "new", { client: id }))}>
                  Créer un avoir
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<Trash2 />} danger onSelect={del}>
                  Supprimer le client
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        ) : null
      }
    >
      {loading && !data ? (
        <Loading />
      ) : !c || !data ? (
        <NotFound />
      ) : (
        <>
          {/* Balance — the one number that matters */}
          <div className="px-4 pb-4 pt-5 md:px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-muted">{c.balance > 0.005 ? "Solde dû" : c.balance < -0.005 ? "Crédit en faveur du client" : "Solde"}</p>
                <p className={cn("tnum mt-0.5 text-[34px] font-bold leading-none tracking-[-0.02em]", c.balance > 0.005 ? "text-debt" : c.balance < -0.005 ? "text-paid" : "text-ink")}>
                  {c.balance > 0.005 || c.balance < -0.005 ? money(Math.abs(c.balance)) : "À jour"}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {c.overdue > 0 ? <Badge tone="debt">{money(c.overdue)} en retard depuis {c.maxOverdueDays} j</Badge> : null}
                  {c.pendingCheques > 0 ? <Badge tone="due">{money(c.pendingCheques)} en chèques à encaisser</Badge> : null}
                  {c.overLimit ? <Badge tone="debt">Plafond dépassé</Badge> : null}
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-x-5 text-right">
                <div>
                  <dt className="text-[12px] text-muted">Commandé</dt>
                  <dd className="tnum text-sm font-medium">{money(c.ordered)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted">Payé</dt>
                  <dd className="tnum text-sm font-medium">{money(c.paid)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted">Avoirs</dt>
                  <dd className="tnum text-sm font-medium">{money(c.credited)}</dd>
                </div>
              </dl>
            </div>
            {c.creditLimit ? (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[12px] text-muted">
                  <span>Plafond de crédit</span>
                  <span className="tnum">
                    {money(Math.max(0, c.balance))} / {money(c.creditLimit)}
                  </span>
                </div>
                <Progress value={(Math.max(0, c.balance) / c.creditLimit) * 100} tone={c.overLimit ? "debt" : "accent"} />
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button variant="primary" onClick={() => openDrawer(spec("order-form", "new", { client: id }))}>
                <ClipboardList /> Nouvelle commande
              </Button>
              <Button onClick={() => openDrawer(spec("payment-form", "new", { client: id }))}>
                <Banknote /> Encaisser
              </Button>
              {c.orderCount ? (
                <Button onClick={() => openDrawer(spec("order-form", "new", { client: id, repeat: 1 }))}>
                  <Repeat /> Reprendre la dernière
                </Button>
              ) : null}
              {c.phone ? (
                <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-rule-strong px-3.5 text-sm font-medium hover:bg-surface md:h-9 [&_svg]:size-4">
                  <Phone /> Appeler
                </a>
              ) : null}
              {maps ? (
                <a href={maps} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-rule-strong px-3.5 text-sm font-medium hover:bg-surface md:h-9 [&_svg]:size-4">
                  <MapPin /> Itinéraire
                </a>
              ) : null}
            </div>
          </div>

          <Tabs
            tabs={[
              { value: "orders", label: "Commandes", count: data.orders.length, content: <OrdersTab d={data} /> },
              { value: "payments", label: "Versements", count: data.payments.length, content: <PaymentsTab d={data} /> },
              { value: "credits", label: "Avoirs", count: data.credits.length, content: <CreditsTab d={data} /> },
              { value: "infos", label: "Infos", content: <InfoTab d={data} /> },
              { value: "contacts", label: "Contacts", count: data.contacts.length, content: <ContactsTab d={data} /> },
              { value: "prices", label: "Prix", count: data.prices.length, content: <PricesTab d={data} /> },
              { value: "visits", label: "Visites", count: data.visits.length, content: <VisitsTab d={data} /> },
              { value: "history", label: "Historique", content: <HistoryTab d={data} /> },
            ]}
          />
        </>
      )}
    </Drawer>
  );
}

function OrdersTab({ d }: { d: ClientDetail }) {
  const { open } = useApp();
  if (!d.orders.length)
    return <Empty title="Aucune commande" text="Les commandes de ce client apparaîtront ici." action={<Button variant="primary" onClick={() => open(spec("order-form", "new", { client: d.client.id }))}><Plus /> Nouvelle commande</Button>} />;
  return (
    <div className="divide-y divide-rule py-1">
      {d.orders.map((o) => (
        <ListRow
          key={o.id}
          onClick={() => open(spec("order", o.id))}
          title={o.number}
          sub={
            <>
              <span>{fmtDate(o.date)}</span>
              <Badge tone={toneOf(PAY_STATE, o.payState)}>{labelOf(PAY_STATE, o.payState)}</Badge>
              {o.status !== "livree" ? <Badge tone={toneOf(ORDER_STATUS, o.status)}>{labelOf(ORDER_STATUS, o.status)}</Badge> : null}
            </>
          }
          right={<span className="tnum font-medium">{money(o.total)}</span>}
          rightSub={o.balance > 0.005 ? <span className="tnum font-medium text-debt">reste {money(o.balance)}</span> : null}
        />
      ))}
    </div>
  );
}

function PaymentsTab({ d }: { d: ClientDetail }) {
  const { open } = useApp();
  if (!d.payments.length)
    return <Empty title="Aucun versement" text="Enregistrez un versement quand le client paie." action={<Button variant="primary" onClick={() => open(spec("payment-form", "new", { client: d.client.id }))}><Banknote /> Encaisser</Button>} />;
  return (
    <div className="divide-y divide-rule py-1">
      {d.payments.map((p) => (
        <ListRow
          key={p.id}
          onClick={() => open(spec("payment-form", p.id))}
          title={`${labelOf(PAYMENT_METHODS, p.method)}${p.reference ? ` n° ${p.reference}` : ""}`}
          sub={
            <>
              <span>{fmtDate(p.date)}</span>
              {p.orderNumber ? <span>{p.orderNumber}</span> : null}
              {p.method === "cheque" || p.method === "traite" ? <Badge tone={toneOf(PAYMENT_STATUS, p.status)}>{labelOf(PAYMENT_STATUS, p.status)}</Badge> : null}
              {p.dueDate && p.status === "en_attente" ? <span>échéance {fmtDate(p.dueDate)}</span> : null}
            </>
          }
          right={<span className={cn("tnum font-medium", p.status === "rejete" ? "text-muted line-through" : "text-paid")}>{money(p.amount)}</span>}
        />
      ))}
    </div>
  );
}

function CreditsTab({ d }: { d: ClientDetail }) {
  const { open } = useApp();
  if (!d.credits.length)
    return <Empty title="Aucun avoir" text="Un avoir enregistre un retour de marchandise et réduit ce que le client doit." action={<Button onClick={() => open(spec("credit-form", "new", { client: d.client.id }))}><Undo2 /> Créer un avoir</Button>} />;
  return (
    <div className="divide-y divide-rule py-1">
      {d.credits.map((c) => (
        <ListRow
          key={c.id}
          onClick={() => open(spec("credit-form", c.id))}
          title={c.number}
          sub={
            <>
              <span>{fmtDate(c.date)}</span>
              {c.reason ? <span>{c.reason}</span> : null}
              {c.orderNumber ? <span>{c.orderNumber}</span> : null}
            </>
          }
          right={<span className="tnum font-medium">{money(c.amount)}</span>}
        />
      ))}
    </div>
  );
}

function InfoTab({ d }: { d: ClientDetail }) {
  const { lookups } = useApp();
  const c = d.client;
  const fields = lookups.fields.filter((f) => f.entity === "client");
  return (
    <div className="px-4 py-2 md:px-5">
      <dl className="divide-y divide-rule">
        <KV label="Téléphone">{c.phone ?? <span className="text-faint">—</span>}</KV>
        <KV label="E-mail">{c.email ?? <span className="text-faint">—</span>}</KV>
        <KV label="Adresse">{[c.address, c.city, c.wilaya].filter(Boolean).join(", ") || <span className="text-faint">—</span>}</KV>
        <KV label="Délai de paiement">{c.paymentTermsDays != null ? `${c.paymentTermsDays} jours` : `Par défaut (${lookups.settings.defaultTermsDays} jours)`}</KV>
        <KV label="Remise habituelle">{c.discountPct ? `${c.discountPct} %` : "Aucune"}</KV>
        <KV label="Plafond de crédit">{c.creditLimit ? money(c.creditLimit) : "Aucun"}</KV>
        <KV label="Étiquettes">
          {c.tags.length ? (
            <span className="flex flex-wrap justify-end gap-1">
              {c.tags.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
            </span>
          ) : (
            <span className="text-faint">—</span>
          )}
        </KV>
        <KV label="Dernière commande">{c.lastOrderDate ? fmtDate(c.lastOrderDate) : "—"}</KV>
        <KV label="Dernière visite">{c.lastVisitDate ? fmtDate(c.lastVisitDate) : "—"}</KV>
        {fields.map((f) => (
          <KV key={f.id} label={f.label}>
            {displayCustom(f, c.custom?.[f.key]) || <span className="text-faint">—</span>}
          </KV>
        ))}
      </dl>
      {c.notes ? <p className="mt-3 whitespace-pre-wrap rounded-sm bg-surface p-3 text-sm text-ink-2">{c.notes}</p> : null}
    </div>
  );
}

function ContactsTab({ d }: { d: ClientDetail }) {
  const { mutated } = useApp();
  const [edit, setEdit] = React.useState<null | { id?: number; name: string; role: string; phone: string; email: string; isPrimary: boolean }>(null);
  const [saving, setSaving] = React.useState(false);
  const save = async () => {
    if (!edit) return;
    setSaving(true);
    const res = await saveContact({ ...edit, clientId: d.client.id });
    setSaving(false);
    if (report(res)) {
      setEdit(null);
      mutated();
    }
  };
  return (
    <div className="py-1">
      {d.contacts.length === 0 ? <Empty title="Aucun contact" text="Ajoutez le gérant, le chef de rayon ou le comptable du magasin." /> : null}
      <div className="divide-y divide-rule">
        {d.contacts.map((ct) => (
          <div key={ct.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                {ct.name}
                {ct.isPrimary ? <Star className="size-3.5 fill-current text-due" aria-label="Contact principal" /> : null}
              </p>
              <p className="truncate text-[13px] text-muted">{[ct.role, ct.phone, ct.email].filter(Boolean).join(", ")}</p>
            </div>
            {ct.phone ? (
              <a href={`tel:${ct.phone.replace(/\s/g, "")}`} aria-label={`Appeler ${ct.name}`} className="flex size-9 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink">
                <Phone className="size-4" />
              </a>
            ) : null}
            <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => setEdit({ id: ct.id, name: ct.name, role: ct.role ?? "", phone: ct.phone ?? "", email: ct.email ?? "", isPrimary: ct.isPrimary })}>
              <Pencil />
            </Button>
          </div>
        ))}
      </div>
      <div className="px-4 pt-2 md:px-5">
        <Button onClick={() => setEdit({ name: "", role: "", phone: "", email: "", isPrimary: d.contacts.length === 0 })}>
          <Plus /> Ajouter un contact
        </Button>
      </div>
      <Dialog
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        size="sm"
        title={edit?.id ? "Modifier le contact" : "Nouveau contact"}
        footer={
          <>
            {edit?.id ? (
              <Button
                variant="danger"
                className="mr-auto"
                onClick={async () => {
                  if (report(await deleteContact(edit.id!))) {
                    setEdit(null);
                    mutated();
                  }
                }}
              >
                Supprimer
              </Button>
            ) : null}
            <Button onClick={() => setEdit(null)}>Annuler</Button>
            <Button variant="primary" loading={saving} onClick={save}>
              Enregistrer
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-3">
            <Field label="Nom">
              <Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="Fonction">
              <Input value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })} placeholder="Ex. Chef de rayon" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Téléphone">
                <Input type="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
              </Field>
              <Field label="E-mail">
                <Input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 pt-1">
              <span className="text-sm">Contact principal</span>
              <Switch checked={edit.isPrimary} onCheckedChange={(v) => setEdit({ ...edit, isPrimary: v })} />
            </label>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function PricesTab({ d }: { d: ClientDetail }) {
  const { lookups, mutated } = useApp();
  const [adding, setAdding] = React.useState(false);
  const [productId, setProductId] = React.useState<string | null>(null);
  const [price, setPrice] = React.useState("");
  const product = lookups.products.find((p) => String(p.id) === productId);
  const save = async (pid: number, value: number | null) => {
    if (report(await setClientPrice(d.client.id, pid, value))) mutated();
  };
  return (
    <div className="py-1">
      <p className="px-4 pb-2 pt-3 text-[13px] text-muted md:px-5">
        Ces prix remplacent le prix catalogue dans les nouvelles commandes de ce client.
        {d.client.discountPct ? ` Sa remise habituelle de ${d.client.discountPct} % s'applique en plus.` : ""}
      </p>
      <div className="divide-y divide-rule">
        {d.prices.map((p) => (
          <div key={p.productId} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{p.name}</p>
              <p className="text-[13px] text-muted">
                Catalogue <span className="tnum line-through">{money(p.basePrice)}</span>
              </p>
            </div>
            <span className="tnum text-sm font-semibold">{money(p.unitPrice)}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Retirer le prix spécial" onClick={() => save(p.productId, null)}>
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
      <div className="px-4 pt-2 md:px-5">
        <Button onClick={() => setAdding(true)}>
          <Plus /> Ajouter un prix spécial
        </Button>
      </div>
      <Dialog
        open={adding}
        onOpenChange={setAdding}
        size="sm"
        title="Prix spécial"
        description={`Prix unitaire négocié avec ${d.client.name}.`}
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Annuler</Button>
            <Button
              variant="primary"
              disabled={!productId || !price}
              onClick={async () => {
                await save(Number(productId), toNumber(price));
                setAdding(false);
                setProductId(null);
                setPrice("");
              }}
            >
              Enregistrer le prix
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Produit">
            <Combobox
              value={productId}
              onChange={(v) => {
                setProductId(v);
                const p = lookups.products.find((x) => String(x.id) === v);
                if (p) setPrice(String(p.unitPrice));
              }}
              options={lookups.products.map((p) => ({ value: String(p.id), label: p.name, sub: p.ref ?? undefined, right: money(p.unitPrice) }))}
              placeholder="Choisir un produit"
            />
          </Field>
          <Field label="Prix unitaire" hint={product ? `Prix catalogue : ${money(product.unitPrice)}` : undefined}>
            <NumberInput value={price} onChange={setPrice} suffix="DA" />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}

function VisitsTab({ d }: { d: ClientDetail }) {
  const { open } = useApp();
  return (
    <div className="py-1">
      {d.visits.length === 0 ? <Empty title="Aucune visite" text="Planifiez vos passages chez ce client." /> : null}
      <div className="divide-y divide-rule">
        {d.visits.map((v) => (
          <ListRow
            key={v.id}
            onClick={() => open(spec("visit-form", v.id))}
            title={fmtDate(v.date, "day")}
            sub={
              <>
                <Badge tone={toneOf(VISIT_STATUS, v.status)}>{labelOf(VISIT_STATUS, v.status)}</Badge>
                {v.notes ? <span className="truncate">{v.notes}</span> : null}
              </>
            }
            right={<span className="text-[13px] text-muted">{relativeDays(v.date)}</span>}
          />
        ))}
      </div>
      <div className="px-4 pt-2 md:px-5">
        <Button onClick={() => open(spec("visit-form", "new", { client: d.client.id }))}>
          <CalendarPlus /> Planifier une visite
        </Button>
      </div>
    </div>
  );
}

function HistoryTab({ d }: { d: ClientDetail }) {
  if (!d.activity.length) return <Empty title="Aucun historique" text="Chaque modification sur ce client sera notée ici." />;
  return (
    <ol className="px-4 py-3 md:px-5">
      {d.activity.map((a) => (
        <li key={a.id} className="relative flex gap-3 pb-4 pl-4 before:absolute before:bottom-0 before:left-[3px] before:top-2 before:w-px before:bg-rule last:before:hidden">
          <span className="absolute left-0 top-1.5 size-[7px] rounded-full bg-rule-strong" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink">{a.summary}</p>
            <p className="text-[12px] text-muted">{dateTime(a.createdAt)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}


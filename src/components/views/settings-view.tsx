"use client";

import * as React from "react";
import { Download, Pencil, RotateCcw, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button, Field, Input, NumberInput, cn, toNumber } from "@/components/ui/core";
import { Dialog, Select } from "@/components/ui/overlay";
import { report, toast } from "@/components/ui/toast";
import { PageHeader } from "@/components/app/shell";
import { useApp } from "@/components/app/provider";
import { deleteField, getBackup, purge, restore, saveSettings, updateField, type Entity } from "@/server/actions";
import { setPin } from "@/server/auth-actions";
import { exportExcel } from "@/lib/export";
import { date as fmtDate, dateTime, money } from "@/lib/format";
import { labelOf, ORDER_STATUS, PAY_STATE, PAYMENT_METHODS, PAYMENT_STATUS, VISIT_STATUS } from "@/lib/labels";
import type { AppSettings, Company, FieldDef } from "@/lib/types";

type TrashItem = { id: number; label: string; at: string; amount?: number; entity: Entity; kind: string };

const SECTIONS = [
  { id: "entreprise", label: "Entreprise" },
  { id: "preferences", label: "Préférences" },
  { id: "securite", label: "Sécurité" },
  { id: "colonnes", label: "Colonnes personnalisées" },
  { id: "sauvegarde", label: "Sauvegarde" },
  { id: "corbeille", label: "Corbeille" },
];

export function SettingsView({
  settings,
  fields,
  trash,
  username,
  usingDefaultPassword,
  storage,
  blob,
}: {
  settings: AppSettings;
  fields: FieldDef[];
  trash: TrashItem[];
  username: string;
  usingDefaultPassword: boolean;
  storage: "neon" | "local";
  blob: boolean;
}) {
  return (
    <>
      <PageHeader title="Paramètres" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="hidden lg:block" aria-label="Sections">
          <ul className="sticky top-6 flex flex-col gap-0.5">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex h-9 items-center rounded-sm px-2.5 text-sm text-ink-2 hover:bg-surface hover:text-ink">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex max-w-[760px] flex-col gap-6">
          <CompanySection company={settings.company} />
          <PrefsSection settings={settings} />
          <SecuritySection settings={settings} username={username} usingDefaultPassword={usingDefaultPassword} />
          <FieldsSection fields={fields} />
          <BackupSection storage={storage} blob={blob} />
          <TrashSection items={trash} />
        </div>
      </div>
    </>
  );
}

function Card({ id, title, text, children, footer }: { id: string; title: string; text?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 overflow-hidden rounded-md border border-rule">
      <div className="px-4 pb-1 pt-4 md:px-5">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {text ? <p className="mt-0.5 text-sm text-muted">{text}</p> : null}
      </div>
      <div className="px-4 py-4 md:px-5">{children}</div>
      {footer ? <div className="flex justify-end gap-2 border-t border-rule bg-surface/60 px-4 py-3 md:px-5">{footer}</div> : null}
    </section>
  );
}

function CompanySection({ company }: { company: Company }) {
  const [c, setC] = React.useState(company);
  const [saving, setSaving] = React.useState(false);
  const set = (p: Partial<Company>) => setC((x) => ({ ...x, ...p }));
  return (
    <Card
      id="entreprise"
      title="Entreprise"
      text="Ces informations figurent en haut des bons de commande, bons de livraison et relevés PDF."
      footer={
        <Button
          variant="primary"
          loading={saving}
          onClick={async () => {
            setSaving(true);
            report(await saveSettings({ company: c }));
            setSaving(false);
          }}
        >
          Enregistrer
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom affiché" className="sm:col-span-2">
          <Input value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. Distribution Benali" />
        </Field>
        <Field label="Votre nom">
          <Input value={c.owner} onChange={(e) => set({ owner: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={c.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="E-mail">
          <Input value={c.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Adresse">
          <Input value={c.address} onChange={(e) => set({ address: e.target.value })} />
        </Field>
        <Field label="N° RC">
          <Input value={c.rc} onChange={(e) => set({ rc: e.target.value })} />
        </Field>
        <Field label="NIF">
          <Input value={c.nif} onChange={(e) => set({ nif: e.target.value })} />
        </Field>
      </div>
    </Card>
  );
}

function PrefsSection({ settings }: { settings: AppSettings }) {
  const [terms, setTerms] = React.useState(String(settings.defaultTermsDays));
  const [commission, setCommission] = React.useState(String(settings.defaultCommission));
  const [saving, setSaving] = React.useState(false);
  return (
    <Card
      id="preferences"
      title="Préférences"
      footer={
        <Button
          variant="primary"
          loading={saving}
          onClick={async () => {
            setSaving(true);
            report(await saveSettings({ defaultTermsDays: Math.max(0, Math.round(toNumber(terms, 30))), defaultCommission: toNumber(commission) }));
            setSaving(false);
          }}
        >
          Enregistrer
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Délai de paiement par défaut" hint="Sert à calculer l'échéance des commandes. Chaque client peut avoir son propre délai.">
          <NumberInput value={terms} onChange={setTerms} suffix="jours" inputClassName="pr-14" />
        </Field>
        <Field label="Taux de commission par défaut" hint="Appliqué aux produits qui n'ont pas leur propre taux.">
          <NumberInput value={commission} onChange={setCommission} suffix="%" />
        </Field>
      </div>
    </Card>
  );
}

function SecuritySection({ settings, username, usingDefaultPassword }: { settings: AppSettings; username: string; usingDefaultPassword: boolean }) {
  const { mutated } = useApp();
  const [pinOpen, setPinOpen] = React.useState(false);
  const [pin, setPinVal] = React.useState("");
  const [pin2, setPin2] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);
  const [minutes, setMinutes] = React.useState(String(settings.autoLockMinutes));

  const savePin = async () => {
    if (!/^\d{4,6}$/.test(pin)) return setErr("Le code doit faire 4 à 6 chiffres.");
    if (pin !== pin2) return setErr("Les deux codes ne correspondent pas.");
    const res = await setPin(pin);
    if (res.ok) {
      if (!settings.autoLockMinutes) await saveSettings({ autoLockMinutes: 10 });
      toast("Code enregistré. L'application se verrouille après 10 minutes sans activité.");
      setPinOpen(false);
      setPinVal("");
      setPin2("");
      setMinutes(settings.autoLockMinutes ? minutes : "10");
      mutated();
    } else setErr(res.error);
  };

  return (
    <Card id="securite" title="Sécurité" text="L'accès est protégé par votre identifiant et votre mot de passe. Le code PIN verrouille l'écran quand vous laissez l'application ouverte.">
      <div className="flex flex-col divide-y divide-rule">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <p className="text-sm font-medium">Compte</p>
            <p className="text-[13px] text-muted">
              Identifiant : <span className="font-medium text-ink">{username}</span>
            </p>
          </div>
          {usingDefaultPassword ? (
            <Badge tone="debt">
              <TriangleAlert className="size-3.5" /> Mot de passe de développement
            </Badge>
          ) : (
            <Badge tone="paid">
              <ShieldCheck className="size-3.5" /> Mot de passe personnel
            </Badge>
          )}
        </div>
        <div className="py-4 text-[13px] text-muted">
          Pour changer le mot de passe, lancez <code className="rounded-[4px] bg-surface px-1.5 py-0.5 text-ink">node scripts/hash-password.mjs &quot;nouveau mot de passe&quot;</code> puis remplacez <code className="rounded-[4px] bg-surface px-1.5 py-0.5 text-ink">AUTH_PASSWORD_HASH</code> dans les variables d&apos;environnement Vercel et redéployez.
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <p className="text-sm font-medium">Code PIN</p>
            <p className="text-[13px] text-muted">{settings.hasPin ? "Un code est défini." : "Aucun code : l'application ne se verrouille pas."}</p>
          </div>
          <div className="flex gap-2">
            {settings.hasPin ? (
              <Button
                variant="danger"
                onClick={async () => {
                  const res = await setPin(null);
                  if (res.ok) {
                    toast("Code supprimé, le verrouillage est désactivé");
                    mutated();
                  }
                }}
              >
                Supprimer
              </Button>
            ) : null}
            <Button onClick={() => setPinOpen(true)}>{settings.hasPin ? "Changer le code" : "Définir un code"}</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div>
            <p className="text-sm font-medium">Verrouillage automatique</p>
            <p className="text-[13px] text-muted">Après combien de temps sans activité demander le code.</p>
          </div>
          <div className="w-[180px]">
            <Select
              value={minutes}
              onChange={async (v) => {
                setMinutes(v);
                if (report(await saveSettings({ autoLockMinutes: Number(v) }))) mutated();
              }}
              options={[
                { value: "0", label: "Jamais" },
                { value: "2", label: "2 minutes" },
                { value: "5", label: "5 minutes" },
                { value: "10", label: "10 minutes" },
                { value: "30", label: "30 minutes" },
                { value: "60", label: "1 heure" },
              ]}
            />
          </div>
        </div>
        {!settings.hasPin && minutes !== "0" ? <p className="pt-2 text-[13px] text-due">Définissez un code pour activer le verrouillage.</p> : null}
      </div>
      <Dialog
        open={pinOpen}
        onOpenChange={setPinOpen}
        size="sm"
        title="Code PIN"
        description="4 à 6 chiffres, faciles à taper sur téléphone."
        footer={
          <>
            <Button onClick={() => setPinOpen(false)}>Annuler</Button>
            <Button variant="primary" onClick={savePin}>
              Enregistrer le code
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            savePin();
          }}
        >
          <Field label="Nouveau code">
            <Input autoFocus inputMode="numeric" type="password" maxLength={6} value={pin} onChange={(e) => { setPinVal(e.target.value.replace(/\D/g, "")); setErr(null); }} />
          </Field>
          <Field label="Confirmer le code" error={err}>
            <Input inputMode="numeric" type="password" maxLength={6} value={pin2} onChange={(e) => { setPin2(e.target.value.replace(/\D/g, "")); setErr(null); }} />
          </Field>
        </form>
      </Dialog>
    </Card>
  );
}

const ENTITY_LABEL: Record<string, string> = { client: "Clients", order: "Commandes", product: "Produits", payment: "Versements", expense: "Dépenses" };
const TYPE_LABEL: Record<string, string> = { text: "Texte", number: "Nombre", date: "Date", select: "Liste de choix", checkbox: "Oui / Non" };

function FieldsSection({ fields }: { fields: FieldDef[] }) {
  const { mutated } = useApp();
  const [edit, setEdit] = React.useState<FieldDef | null>(null);
  const [label, setLabel] = React.useState("");
  const [options, setOptions] = React.useState("");
  const grouped = Object.keys(ENTITY_LABEL).map((e) => [e, fields.filter((f) => f.entity === e)] as const).filter(([, l]) => l.length);
  return (
    <Card id="colonnes" title="Colonnes personnalisées" text="Ajoutez des colonnes depuis le bouton Colonnes de chaque tableau. Vous pouvez les renommer ou les supprimer ici.">
      {grouped.length === 0 ? (
        <p className="text-sm text-muted">Aucune colonne personnalisée pour l&apos;instant.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {grouped.map(([entity, list]) => (
            <div key={entity}>
              <p className="mb-1.5 text-[13px] font-semibold text-ink-2">{ENTITY_LABEL[entity]}</p>
              <ul className="divide-y divide-rule rounded-sm border border-rule">
                {list.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm">{f.label}</span>
                    <span className="text-[12px] text-muted">{TYPE_LABEL[f.type]}</span>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Modifier ${f.label}`}
                      onClick={() => {
                        setEdit(f);
                        setLabel(f.label);
                        setOptions(f.options.join(", "));
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Supprimer ${f.label}`}
                      className="hover:text-debt"
                      onClick={async () => {
                        if (report(await deleteField(f.id))) mutated();
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Dialog
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        size="sm"
        title="Modifier la colonne"
        footer={
          <>
            <Button onClick={() => setEdit(null)}>Annuler</Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!edit) return;
                if (report(await updateField(edit.id, { label, options: edit.type === "select" ? options.split(",") : undefined }))) mutated();
                setEdit(null);
              }}
            >
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Nom">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          {edit?.type === "select" ? (
            <Field label="Choix possibles" hint="Séparés par des virgules.">
              <Input value={options} onChange={(e) => setOptions(e.target.value)} />
            </Field>
          ) : null}
        </div>
      </Dialog>
    </Card>
  );
}

function BackupSection({ storage, blob }: { storage: "neon" | "local"; blob: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const b = await getBackup();
      await exportExcel("sauvegarde-qehba", [
        {
          name: "Clients",
          headers: ["ID", "Nom", "Enseigne", "Téléphone", "E-mail", "Ville", "Wilaya", "Adresse", "Étiquettes", "Délai (j)", "Remise %", "Plafond", "Solde dû", "En retard", "Notes"],
          rows: b.clients.map((c) => [c.id, c.name, c.chain, c.phone, c.email, c.city, c.wilaya, c.address, c.tags.join(", "), c.paymentTermsDays, c.discountPct, c.creditLimit, c.balance, c.overdue, c.notes]),
        },
        {
          name: "Commandes",
          headers: ["ID", "N°", "Client", "Date", "Échéance", "Livraison", "N° BL", "Remise %", "Total", "Payé", "Avoirs", "Reste", "Paiement", "Commission", "Note"],
          rows: b.orders.map((o) => [o.id, o.number, o.clientName, fmtDate(o.date, "num"), fmtDate(o.dueDate, "num"), labelOf(ORDER_STATUS, o.status), o.deliveryNumber, o.discountPct, o.total, o.paid, o.credited, o.balance, labelOf(PAY_STATE, o.payState), o.commission, o.notes]),
        },
        {
          name: "Lignes de commande",
          headers: ["Commande ID", "Produit", "Unités", "U / carton", "Prix unitaire", "Remise %", "Montant"],
          rows: b.items.map((i) => [i.orderId, i.productName, i.units, i.unitsPerCarton, i.unitPrice, i.discountPct, i.lineTotal]),
        },
        {
          name: "Versements",
          headers: ["ID", "Date", "Client", "Montant", "Mode", "État", "N°", "Banque", "Échéance", "Commande", "Note"],
          rows: b.payments.map((p) => [p.id, fmtDate(p.date, "num"), p.clientName, p.amount, labelOf(PAYMENT_METHODS, p.method), labelOf(PAYMENT_STATUS, p.status), p.reference, p.bank, fmtDate(p.dueDate, "num"), p.orderNumber, p.notes]),
        },
        { name: "Avoirs", headers: ["N°", "Date", "Client", "Montant", "Motif", "Produits", "Commande"], rows: b.credits.map((c) => [c.number, fmtDate(c.date, "num"), c.clientName, c.amount, c.reason, c.lines, c.orderNumber]) },
        {
          name: "Produits",
          headers: ["ID", "Réf.", "Nom", "Catégorie", "Contenance", "U / carton", "Prix unitaire", "Prix d'achat", "Commission %", "Stock (u)", "Actif"],
          rows: b.products.map((p) => [p.id, p.ref, p.name, p.category, p.unitLabel, p.unitsPerCarton, p.unitPrice, p.costPrice, p.commissionRate, p.stock, p.active ? "Oui" : "Non"]),
        },
        { name: "Visites", headers: ["Date", "Client", "Ville", "État", "Note"], rows: b.visits.map((v) => [fmtDate(v.date, "num"), v.clientName, v.clientCity, labelOf(VISIT_STATUS, v.status), v.notes]) },
        { name: "Dépenses", headers: ["Date", "Catégorie", "Montant", "Description"], rows: b.expenses.map((e) => [fmtDate(e.date, "num"), e.category, e.amount, e.description]) },
        { name: "Objectifs", headers: ["Mois", "Objectif"], rows: b.targets.map((t) => [t.month, t.amount]) },
      ]);
      toast("Sauvegarde téléchargée");
    } catch {
      toast("La sauvegarde a échoué. Réessayez.", { tone: "error" });
    }
    setBusy(false);
  };
  return (
    <Card
      id="sauvegarde"
      title="Sauvegarde"
      text="Téléchargez toutes vos données dans un seul fichier Excel, une feuille par type. Gardez-en une copie chaque mois."
      footer={
        <Button variant="primary" loading={busy} onClick={run}>
          <Download /> Télécharger la sauvegarde
        </Button>
      }
    >
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2 rounded-sm bg-surface px-3 py-2">
          <dt className="text-muted">Base de données</dt>
          <dd className="font-medium">{storage === "neon" ? "Neon (en ligne)" : "Locale (développement)"}</dd>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-sm bg-surface px-3 py-2">
          <dt className="text-muted">Photos</dt>
          <dd className={cn("font-medium", !blob && storage === "neon" && "text-due")}>{blob ? "Vercel Blob" : storage === "neon" ? "Non configuré" : "Dossier local"}</dd>
        </div>
      </dl>
    </Card>
  );
}

function TrashSection({ items }: { items: TrashItem[] }) {
  const { mutated } = useApp();
  return (
    <Card id="corbeille" title="Corbeille" text="Les éléments supprimés restent ici. Restaurez-les ou supprimez-les définitivement.">
      {items.length === 0 ? (
        <p className="text-sm text-muted">La corbeille est vide.</p>
      ) : (
        <ul className="max-h-[420px] divide-y divide-rule overflow-y-auto rounded-sm border border-rule">
          {items.map((it) => (
            <li key={`${it.entity}${it.id}`} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <span className="text-muted">{it.kind} :</span> {it.label}
                  {it.amount ? <span className="tnum text-muted"> ({money(it.amount)})</span> : null}
                </p>
                <p className="text-[12px] text-faint">Supprimé le {dateTime(it.at)}</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  if (report(await restore(it.entity, [it.id], it.at))) mutated();
                }}
              >
                <RotateCcw /> Restaurer
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Supprimer définitivement"
                className="hover:text-debt"
                onClick={async () => {
                  if (report(await purge(it.entity, [it.id]))) mutated();
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

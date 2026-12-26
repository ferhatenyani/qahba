"use client";

import * as React from "react";
import { Check, Trash2 } from "lucide-react";
import { useData } from "@/components/app/provider";
import { MoneyInput, StatusBadge, amountString, amountValue } from "@/components/app/parts";
import { Button, Chips, Empty, Field, Input, cn } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Combobox, DatePicker } from "@/components/ui/pickers";
import { confirmAction } from "@/components/ui/confirm";
import { report, toast } from "@/components/ui/toast";
import { deletePayment, payClient, restorePayment, savePayment } from "@/server/actions";
import { date as fmtDate, money } from "@/lib/format";
import { PAYMENT_METHODS, methodLabel } from "@/lib/labels";
import { EPS, splitPayment } from "@/lib/ledger";
import type { SheetProps } from "./host";

function methodOptions(current: string) {
  return PAYMENT_METHODS.some((m) => m.value === current) ? PAYMENT_METHODS : [...PAYMENT_METHODS, { value: current, label: methodLabel(current) }];
}

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="rounded-md bg-debt-soft px-3 py-2.5 text-[14px] text-debt">
      {error}
    </p>
  ) : null;
}

/* ------------------------------------------------------------------
   Payment of one order (new or edit). payment-form:new~order=12 / payment-form:34
   ------------------------------------------------------------------ */

export function PaymentForm({ spec: sp, open, onClose }: SheetProps) {
  const { L } = useData();
  const isEdit = sp.id !== "new";
  const payment = isEdit ? L.payments.find((p) => p.id === Number(sp.id)) : undefined;
  const fixedOrderId = payment?.orderId ?? (sp.params.order ? Number(sp.params.order) : null);
  const [orderId, setOrderId] = React.useState<number | null>(fixedOrderId);
  const order = orderId ? L.orderById.get(orderId) : undefined;

  const own = payment && order ? order.allocations.filter((a) => a.paymentId === payment.id).reduce((n, a) => n + a.amount, 0) : 0;
  const max = order ? Math.round((order.balance + own) * 100) / 100 : 0;

  const [amount, setAmount] = React.useState(payment ? amountString(payment.amount) : order ? amountString(order.balance) : "");
  const [date, setDate] = React.useState(payment?.date ?? L.today);
  const [method, setMethod] = React.useState(payment?.method ?? "especes");
  const [notes, setNotes] = React.useState(payment?.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const [deleting, startDelete] = React.useTransition();

  if (isEdit && !payment) {
    return (
      <Drawer open={open} onOpenChange={(v) => !v && onClose()} title="Paiement">
        <Empty title="Paiement introuvable" text="Il a peut-être été supprimé." />
      </Drawer>
    );
  }

  // Legacy payments were not always linked to an order: let the user pick one.
  const clientOrders = payment && !fixedOrderId ? L.orders.filter((o) => o.clientId === payment.clientId) : [];

  const n = amountValue(amount);
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!orderId) return setError("Choisissez la commande payée.");
    if (n <= 0) return setError("Indiquez le montant payé.");
    if (n > max + EPS) return setError(max > EPS ? `Le montant dépasse le reste à payer (${money(max)}).` : "Cette commande est déjà payée.");
    start(async () => {
      const res = await savePayment({ id: payment?.id, orderId, amount: n, date, method, notes });
      if (res.ok) {
        report(res);
        onClose();
      } else setError(res.error);
    });
  };

  const remove = async () => {
    if (!payment) return;
    const ok = await confirmAction({ title: "Supprimer ce paiement ?", text: `${money(payment.amount)} du ${fmtDate(payment.date, "short")}. Le montant redeviendra dû.`, confirmLabel: "Supprimer", danger: true });
    if (!ok) return;
    startDelete(async () => {
      const res = await deletePayment(payment.id);
      if (res.ok) {
        onClose();
        const token = res.data!.token;
        toast(res.message!, { action: { label: "Annuler", onClick: () => restorePayment(payment.id, token).then((r) => report(r)) } });
      } else report(res);
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isEdit ? "Modifier le paiement" : "Ajouter un paiement"}
      description={order ? `${order.clientName} · ${order.number}` : payment?.clientName}
      width="sm"
      footer={
        <>
          {isEdit ? (
            <Button variant="ghost" size="icon" aria-label="Supprimer le paiement" onClick={remove} loading={deleting} className="text-debt hover:bg-debt-soft hover:text-debt">
              {deleting ? null : <Trash2 />}
            </Button>
          ) : null}
          <Button type="submit" form="payment-form" variant="primary" size="lg" loading={pending} className="flex-1 md:ml-auto md:flex-none">
            Enregistrer le paiement
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="flex flex-col gap-5 p-4 md:p-5">
        {clientOrders.length ? (
          <Field label="Commande payée">
            <Combobox
              value={orderId ? String(orderId) : null}
              onChange={(v) => setOrderId(v ? Number(v) : null)}
              options={clientOrders.map((o) => ({ value: String(o.id), label: o.number, sub: fmtDate(o.date, "short"), right: <span className="tnum">{money(o.total)}</span> }))}
              placeholder="Choisir la commande…"
            />
          </Field>
        ) : null}

        {order ? (
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface p-3 text-[13px]">
            <div>
              <p className="text-muted">Total</p>
              <p className="tnum font-semibold">{money(order.total)}</p>
            </div>
            <div>
              <p className="text-muted">Déjà payé</p>
              <p className="tnum font-semibold text-paid">{money(Math.round((order.paid - own) * 100) / 100)}</p>
            </div>
            <div className="text-right">
              <p className="text-muted">Reste</p>
              <p className={cn("tnum font-semibold", order.old ? "text-debt" : "text-due")}>{money(max)}</p>
            </div>
          </div>
        ) : null}

        <Field label="Montant payé">
          <MoneyInput value={amount} onChange={setAmount} size="lg" autoFocus />
          {order && max > EPS ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <QuickAmount active={Math.abs(n - max) < EPS} onClick={() => setAmount(amountString(max))}>
                Tout le reste · {money(max)}
              </QuickAmount>
              {max >= 2 ? (
                <QuickAmount active={Math.abs(n - Math.round(max / 2)) < EPS} onClick={() => setAmount(amountString(Math.round(max / 2)))}>
                  La moitié
                </QuickAmount>
              ) : null}
            </div>
          ) : null}
        </Field>

        {order && n > EPS && n <= max + EPS ? (
          <p className="tnum -mt-2 text-[13px] text-muted">
            {n >= max - EPS ? (
              <span className="font-medium text-paid">La commande sera entièrement payée.</span>
            ) : (
              <>
                Il restera <span className="font-semibold text-ink">{money(Math.round((max - n) * 100) / 100)}</span> à payer.
              </>
            )}
          </p>
        ) : null}

        <Field label="Date">
          <DatePicker value={date} onChange={(v) => setDate(v ?? L.today)} />
        </Field>
        <Field label="Mode de paiement">
          <Chips value={method} onChange={setMethod} options={methodOptions(method)} />
        </Field>
        <Field label="Note (facultatif)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="N° de chèque, remarque…" />
        </Field>
        <ErrorText error={error} />
      </form>
    </Drawer>
  );
}

function QuickAmount({ children, onClick, active }: { children: React.ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "tnum inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors md:h-8 md:px-3",
        active ? "border-accent bg-accent-soft text-accent" : "border-rule-strong text-ink-2 hover:bg-surface",
      )}
    >
      {active ? <Check className="size-3.5" /> : null}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------
   "Encaisser": the client pays an amount. Either for one order, or
   spread over their unpaid orders, oldest first. pay:new~client=5
   ------------------------------------------------------------------ */

export function PayForm({ spec: sp, open, onClose }: SheetProps) {
  const { L } = useData();
  const preset = sp.params.client ? Number(sp.params.client) : null;
  const [clientId, setClientId] = React.useState<number | null>(preset && L.clientById.has(preset) ? preset : null);
  const [target, setTarget] = React.useState<"auto" | number>("auto");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(L.today);
  const [method, setMethod] = React.useState("especes");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const client = clientId ? L.clientById.get(clientId) : undefined;
  const debt = client ? Math.round((client.currentDebt + client.oldDebt) * 100) / 100 : 0;
  const open_ = React.useMemo(
    () => (client ? L.orders.filter((o) => o.clientId === client.id && o.balance > EPS).sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1)) : []),
    [client, L.orders],
  );
  const targetOrder = target === "auto" ? undefined : open_.find((o) => o.id === target);
  const max = targetOrder ? targetOrder.balance : debt;
  const n = amountValue(amount);
  const split = target === "auto" && n > 0 ? splitPayment(open_, n) : null;

  React.useEffect(() => {
    setTarget("auto");
    setAmount("");
  }, [clientId]);

  const debtorOptions = React.useMemo(
    () =>
      [...L.clients]
        .sort((a, b) => b.currentDebt + b.oldDebt - (a.currentDebt + a.oldDebt))
        .map((c) => ({
          value: String(c.id),
          label: c.name,
          sub: c.phone ?? c.city ?? undefined,
          right: c.currentDebt + c.oldDebt > EPS ? <span className="tnum text-debt">{money(c.currentDebt + c.oldDebt)}</span> : <span className="text-faint">rien à payer</span>,
          keywords: c.phone ?? "",
        })),
    [L.clients],
  );

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!client) return setError("Choisissez le client qui paie.");
    if (debt <= EPS) return setError("Ce client ne doit rien.");
    if (n <= 0) return setError("Indiquez le montant payé.");
    if (n > max + EPS) return setError(targetOrder ? `Le montant dépasse le reste de cette commande (${money(max)}).` : `Le client ne doit que ${money(debt)}.`);
    start(async () => {
      const res = targetOrder
        ? await savePayment({ orderId: targetOrder.id, amount: n, date, method, notes })
        : await payClient({ clientId: client.id, amount: n, date, method, notes });
      if (res.ok) {
        report(res);
        onClose();
      } else setError(res.error);
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="Encaisser un paiement"
      description={client ? client.name : "Le client paie une commande ou une partie de sa dette"}
      footer={
        <Button type="submit" form="pay-form" variant="primary" size="lg" loading={pending} disabled={!!client && debt <= EPS} className="w-full md:ml-auto md:w-auto">
          Enregistrer le paiement
        </Button>
      }
    >
      <form id="pay-form" onSubmit={submit} className="flex flex-col gap-5 p-4 md:p-5">
        <Field label="Client">
          <Combobox
            value={clientId ? String(clientId) : null}
            onChange={(v) => setClientId(v ? Number(v) : null)}
            options={debtorOptions}
            placeholder="Choisir le client…"
            searchPlaceholder="Nom ou téléphone…"
            emptyText="Aucun client trouvé"
          />
        </Field>

        {client ? (
          debt <= EPS ? (
            <p className="rounded-lg bg-paid-soft px-4 py-3 text-[14px] font-medium text-paid">{client.name} ne doit rien. Toutes ses commandes sont payées.</p>
          ) : (
            <>
              <div className="rounded-lg bg-surface p-3.5">
                <p className="text-[13px] text-muted">Doit au total</p>
                <p className="tnum text-[22px] font-semibold text-debt">{money(debt)}</p>
                {client.oldDebt > EPS ? <p className="tnum text-[13px] text-muted">dont {money(client.oldDebt)} d&apos;anciennes créances</p> : null}
              </div>

              <Field label="Montant payé">
                <MoneyInput value={amount} onChange={setAmount} size="lg" />
                <div className="flex flex-wrap gap-2 pt-1">
                  <QuickAmount active={Math.abs(n - max) < EPS} onClick={() => setAmount(amountString(max))}>
                    {targetOrder ? "Tout le reste" : "Toute la dette"} · {money(max)}
                  </QuickAmount>
                </div>
              </Field>

              <Field label="Le paiement concerne">
                <div className="flex flex-col overflow-hidden rounded-lg border border-rule">
                  <OrderChoice selected={target === "auto"} onClick={() => setTarget("auto")} title="Plusieurs commandes" sub="Les plus anciennes sont payées en premier" right={<span className="tnum">{money(debt)}</span>} />
                  {open_.map((o) => (
                    <OrderChoice
                      key={o.id}
                      selected={target === o.id}
                      onClick={() => setTarget(o.id)}
                      title={`${o.number} · ${fmtDate(o.date)}`}
                      sub={o.notes ?? undefined}
                      badge={<StatusBadge status={o.status} />}
                      right={<span className={cn("tnum", o.old ? "text-debt" : "text-due")}>{money(o.balance)}</span>}
                    />
                  ))}
                </div>
              </Field>

              {split && split.parts.length ? (
                <div className="rise rounded-lg border border-rule p-3.5">
                  <p className="mb-2 text-[13px] font-medium text-muted">Répartition</p>
                  <ul className="flex flex-col gap-1.5 text-[14px]">
                    {split.parts.map((p) => {
                      const o = L.orderById.get(p.orderId)!;
                      return (
                        <li key={p.orderId} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate">
                            {o.number} <span className="text-muted">· {fmtDate(o.date)}</span>
                          </span>
                          <span className="tnum shrink-0 font-medium">
                            {money(p.amount)} {p.settles ? <span className="text-paid">· payée</span> : <span className="text-due">· en partie</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {n > debt + EPS ? <p className="mt-2 text-[13px] text-debt">Le montant dépasse la dette de {money(n - debt)}.</p> : null}
                </div>
              ) : null}

              <Field label="Date">
                <DatePicker value={date} onChange={(v) => setDate(v ?? L.today)} />
              </Field>
              <Field label="Mode de paiement">
                <Chips value={method} onChange={setMethod} options={PAYMENT_METHODS} />
              </Field>
              <Field label="Note (facultatif)">
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="N° de chèque, remarque…" />
              </Field>
            </>
          )
        ) : null}
        <ErrorText error={error} />
      </form>
    </Drawer>
  );
}

function OrderChoice({ selected, onClick, title, sub, right, badge }: { selected: boolean; onClick: () => void; title: string; sub?: string; right: React.ReactNode; badge?: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn("flex items-center gap-3 border-b border-rule px-3.5 py-3 text-left last:border-b-0", selected ? "bg-accent-soft" : "hover:bg-surface")}
    >
      <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", selected ? "border-accent" : "border-rule-strong")}>
        {selected ? <span className="size-2.5 rounded-full bg-accent" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="tnum block truncate text-[14px] font-medium text-ink">{title}</span>
        {sub ? <span className="block truncate text-[13px] text-muted">{sub}</span> : null}
        {badge ? <span className="mt-1 block">{badge}</span> : null}
      </span>
      <span className="shrink-0 text-[14px] font-semibold">{right}</span>
    </button>
  );
}

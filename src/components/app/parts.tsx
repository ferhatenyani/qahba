"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, Search, X } from "lucide-react";
import { Badge, cn, inputClass, useFieldId } from "@/components/ui/core";
import { ago, date as fmtDate, money, plural, time } from "@/lib/format";
import { methodLabel, PAY_STATUS } from "@/lib/labels";
import type { Order, Payment, PayStatus } from "@/lib/ledger";
import { spec, useSheets } from "./provider";

export function StatusBadge({ status, className }: { status: PayStatus; className?: string }) {
  const s = PAY_STATUS[status];
  return (
    <Badge tone={s.tone} className={className}>
      {s.label}
    </Badge>
  );
}

/** Amount typed with French grouping as you type: "12 500,50". */
export function MoneyInput({
  value,
  onChange,
  className,
  autoFocus,
  id,
  placeholder = "0",
  size = "md",
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  autoFocus?: boolean;
  id?: string;
  placeholder?: string;
  size?: "md" | "lg";
}) {
  const fid = useFieldId(id);
  return (
    <div className={cn("relative", className)}>
      <input
        id={fid}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={groupDigits(value)}
        onChange={(e) => onChange(cleanAmount(e.target.value))}
        className={cn(inputClass, "tnum pr-12 font-semibold", size === "lg" && "h-14 text-[24px] md:h-12 md:text-[20px]")}
      />
      <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[14px] font-medium text-muted">DA</span>
    </div>
  );
}

export function cleanAmount(s: string) {
  let v = s.replace(/[^\d.,]/g, "").replace(".", ",");
  const i = v.indexOf(",");
  if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, "").slice(0, 2);
  return v.replace(/^0+(?=\d)/, "");
}

function groupDigits(v: string) {
  if (!v) return "";
  const [int, dec] = v.split(",");
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return dec !== undefined ? `${g},${dec}` : g;
}

export function amountValue(v: string) {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function amountString(n: number) {
  return n ? String(Math.round(n * 100) / 100).replace(".", ",") : "";
}

export function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-faint md:left-3 md:size-4" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(inputClass, "h-11 pl-10 pr-10 md:h-9 md:pl-9")}
      />
      {value ? (
        <button type="button" aria-label="Effacer" onClick={() => onChange("")} className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-faint hover:bg-surface hover:text-ink">
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Total / payé / reste, like the totals line of a spreadsheet. Rows on phones, columns on larger screens. */
export function TotalsBar({ items, className }: { items: { label: string; value: number; tone?: "debt" | "paid" | "due" }[]; className?: string }) {
  return (
    <div
      className={cn("flex flex-col divide-y divide-rule rounded-lg border border-rule bg-surface/60 md:grid md:divide-x md:divide-y-0", className)}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-2.5 md:block md:py-3">
          <p className="truncate text-[14px] font-medium text-muted md:text-[13px]">{it.label}</p>
          <p className={cn("tnum whitespace-nowrap text-[16px] font-semibold md:truncate md:text-[18px]", it.tone === "debt" ? "text-debt" : it.tone === "paid" ? "text-paid" : it.tone === "due" ? "text-due" : "text-ink")}>
            {money(it.value)}
          </p>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Orders ---------------- */

export function OrderList({ orders, showClient = true, limit = 60, empty }: { orders: Order[]; showClient?: boolean; limit?: number; empty?: React.ReactNode }) {
  const { open } = useSheets();
  const [max, setMax] = React.useState(limit);
  React.useEffect(() => setMax(limit), [orders, limit]);
  if (!orders.length) return <>{empty}</>;
  const shown = orders.slice(0, max);
  return (
    <div className="rise">
      {/* Phone: cards */}
      <ul className="flex flex-col divide-y divide-rule overflow-hidden rounded-lg border border-rule md:hidden">
        {shown.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => open(spec("order", o.id))} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-ink">{showClient ? o.clientName : o.notes || o.number}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">
                  {fmtDate(o.date)}
                  {showClient ? ` · ${o.notes || o.number}` : o.notes ? ` · ${o.number}` : ""}
                </span>
                <StatusBadge status={o.status} className="mt-2" />
              </span>
              <span className="shrink-0 text-right">
                <span className="tnum block text-[16px] font-semibold text-ink">{money(o.total)}</span>
                {o.balance > 0.005 ? (
                  <span className={cn("tnum mt-0.5 block text-[13px] font-medium", o.old ? "text-debt" : "text-due")}>Reste {money(o.balance)}</span>
                ) : (
                  <span className="mt-0.5 block text-[13px] text-paid">Payée</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {/* Desktop: table */}
      <div className="hidden overflow-hidden rounded-lg border border-rule md:block">
        <table className="w-full text-sm">
          <thead className="bg-surface text-left text-[12px] font-medium text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium">N°</th>
              {showClient ? <th className="px-3 py-2.5 font-medium">Client</th> : null}
              <th className="px-3 py-2.5 font-medium">Détails</th>
              <th className="px-3 py-2.5 text-right font-medium">Total</th>
              <th className="px-3 py-2.5 text-right font-medium">Payé</th>
              <th className="px-3 py-2.5 text-right font-medium">Reste</th>
              <th className="px-4 py-2.5 font-medium">État</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {shown.map((o) => (
              <tr key={o.id} onClick={() => open(spec("order", o.id))} className="cursor-pointer hover:bg-surface/70">
                <td className="tnum whitespace-nowrap px-4 py-3 text-ink-2">{fmtDate(o.date)}</td>
                <td className="tnum whitespace-nowrap px-3 py-3 text-muted">{o.number}</td>
                {showClient ? <td className="max-w-[220px] truncate px-3 py-3 font-medium text-ink">{o.clientName}</td> : null}
                <td className="max-w-[260px] truncate px-3 py-3 text-muted">{o.notes}</td>
                <td className="tnum whitespace-nowrap px-3 py-3 text-right font-medium text-ink">{money(o.total)}</td>
                <td className="tnum whitespace-nowrap px-3 py-3 text-right text-paid">{o.paid ? money(o.paid) : <span className="text-faint">0</span>}</td>
                <td className={cn("tnum whitespace-nowrap px-3 py-3 text-right font-semibold", o.balance > 0.005 ? (o.old ? "text-debt" : "text-due") : "text-faint")}>
                  {o.balance > 0.005 ? money(o.balance) : "0"}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={o.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {orders.length > max ? (
        <button type="button" onClick={() => setMax((m) => m + 100)} className="mt-3 h-11 w-full rounded-lg border border-rule text-[14px] font-medium text-accent hover:bg-surface md:h-10">
          Afficher plus ({plural(orders.length - max, "commande")} restantes)
        </button>
      ) : null}
    </div>
  );
}

/* ---------------- Payments ---------------- */

export function PaymentList({ payments, showClient = true, empty }: { payments: Payment[]; showClient?: boolean; empty?: React.ReactNode }) {
  const { open } = useSheets();
  const [max, setMax] = React.useState(60);
  if (!payments.length) return <>{empty}</>;
  return (
    <div className="rise">
      <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule">
        {payments.slice(0, max).map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => open(p.orderId ? spec("order", p.orderId) : spec("payment-form", p.id))}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface/70 active:bg-surface md:py-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink md:text-sm">
                  {showClient ? p.clientName : methodLabel(p.method)}
                  {p.orderNumber ? <span className="font-normal text-muted"> · {p.orderNumber}</span> : null}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">
                  {fmtDate(p.date)} à {time(p.createdAt)}
                  {showClient ? ` · ${methodLabel(p.method)}` : ""}
                  {p.notes ? ` · ${p.notes}` : ""}
                </span>
              </span>
              <span className="tnum shrink-0 text-[16px] font-semibold text-paid md:text-[15px]">+{money(p.amount)}</span>
            </button>
          </li>
        ))}
      </ul>
      {payments.length > max ? (
        <button type="button" onClick={() => setMax((m) => m + 100)} className="mt-3 h-11 w-full rounded-lg border border-rule text-[14px] font-medium text-accent hover:bg-surface md:h-10">
          Afficher plus
        </button>
      ) : null}
    </div>
  );
}

/* ---------------- Clients ---------------- */

export function ClientLink({ id, name, className }: { id: number; name: string; className?: string }) {
  return (
    <Link href={`/clients/${id}`} transitionTypes={["nav"]} className={cn("inline-flex items-center gap-1 font-medium text-accent hover:underline", className)}>
      {name}
      <ChevronRight className="size-4" />
    </Link>
  );
}

export function sinceText(iso: string | null, today: string) {
  return iso ? ago(iso, today) : "jamais";
}

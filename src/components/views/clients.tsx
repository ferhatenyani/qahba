"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Download, Phone, UserPlus, Users } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { spec, useData, useSheets } from "@/components/app/provider";
import { SearchBox, TotalsBar, sinceText } from "@/components/app/parts";
import { Button, Card, Empty, Segmented, cn } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { date as fmtDate, money, normalize, plural, round2 } from "@/lib/format";
import { EPS, type Client } from "@/lib/ledger";
import { exportClients } from "@/lib/export";

type Sort = "nom" | "dette" | "recent";
const debtOf = (c: Client) => c.currentDebt + c.oldDebt;

export function ClientsView() {
  const { L } = useData();
  const { open } = useSheets();
  const sp = useSearchParams();
  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState<Sort>(sp.get("tri") === "dette" ? "dette" : "nom");
  const [onlyDebtors, setOnlyDebtors] = React.useState(sp.get("tri") === "dette");
  const dq = React.useDeferredValue(q);

  const list = React.useMemo(() => {
    const nq = normalize(dq);
    let xs = L.clients.filter((c) => !nq || normalize(`${c.name} ${c.phone ?? ""} ${c.city ?? ""} ${c.address ?? ""}`).includes(nq));
    if (onlyDebtors) xs = xs.filter((c) => debtOf(c) > EPS);
    if (sort === "dette") xs = [...xs].sort((a, b) => debtOf(b) - debtOf(a) || b.oldDebt - a.oldDebt);
    if (sort === "recent") xs = [...xs].sort((a, b) => (b.lastOrderDate ?? "").localeCompare(a.lastOrderDate ?? ""));
    return xs;
  }, [L, dq, sort, onlyDebtors]);

  const totals = React.useMemo(
    () => ({
      ordered: round2(list.reduce((n, c) => n + c.ordered, 0)),
      paid: round2(list.reduce((n, c) => n + c.paid, 0)),
      debt: round2(list.reduce((n, c) => n + debtOf(c), 0)),
    }),
    [list],
  );
  const debtorCount = L.clients.filter((c) => debtOf(c) > EPS).length;

  return (
    <Page>
      <PageHeader
        title="Clients"
        description={plural(L.clients.length, "client")}
        actions={
          <>
            <Button className="hidden md:inline-flex" disabled={!list.length} onClick={() => exportClients(list).catch(() => report({ ok: false, error: "L'export a échoué." }))}>
              <Download /> Excel
            </Button>
            <Button variant="primary" onClick={() => open(spec("client-form"))} className="hidden md:inline-flex">
              <UserPlus /> Nouveau client
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Nom, téléphone, ville…" className="md:w-80" />
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { value: "nom", label: "A → Z" },
              { value: "dette", label: "Plus grosse dette" },
              { value: "recent", label: "Commande récente" },
            ]}
          />
          <button
            type="button"
            aria-pressed={onlyDebtors}
            onClick={() => setOnlyDebtors((v) => !v)}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2 rounded-md border px-3.5 text-[14px] font-medium md:h-9 md:text-[13px]",
              onlyDebtors ? "border-debt bg-debt-soft text-debt" : "border-rule-strong text-ink-2 hover:bg-surface",
            )}
          >
            Doivent de l&apos;argent <span className="tnum text-[12px] opacity-80">{debtorCount}</span>
          </button>
        </div>
      </div>

      {list.length ? (
        <TotalsBar
          className="mb-4"
          items={[
            { label: "Total commandé", value: totals.ordered },
            { label: "Total payé", value: totals.paid, tone: "paid" },
            { label: "Reste à payer", value: totals.debt, tone: totals.debt > EPS ? "debt" : undefined },
          ]}
        />
      ) : null}

      {list.length === 0 ? (
        <Card>
          {L.clients.length === 0 ? (
            <Empty
              icon={<Users />}
              title="Aucun client"
              text="Ajoutez un client, ou créez-le directement en enregistrant une commande."
              action={
                <Button variant="primary" onClick={() => open(spec("client-form"))}>
                  <UserPlus /> Nouveau client
                </Button>
              }
            />
          ) : (
            <Empty title="Aucun client trouvé" text="Essayez un autre nom ou numéro." />
          )}
        </Card>
      ) : (
        <div className="rise" key={`${sort}${onlyDebtors}`}>
          {/* Phone */}
          <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule md:hidden">
            {list.map((c) => (
              <li key={c.id}>
                <Link href={`/clients/${c.id}`} transitionTypes={["nav"]} className="flex items-center gap-3 px-4 py-3.5 active:bg-surface">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{c.name}</span>
                    <span className="block truncate text-[13px] text-muted">{[c.phone, c.city].filter(Boolean).join(" · ") || plural(c.orderCount, "commande")}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {debtOf(c) > EPS ? (
                      <>
                        <span className="tnum block text-[16px] font-semibold text-debt">{money(debtOf(c))}</span>
                        {c.oldDebt > EPS ? <span className="block text-[12px] font-medium text-debt">dont anciennes</span> : <span className="block text-[12px] text-muted">à payer</span>}
                      </>
                    ) : (
                      <span className="text-[13px] font-medium text-paid">À jour</span>
                    )}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-faint" />
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop */}
          <div className="hidden overflow-hidden rounded-lg border border-rule md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-[12px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Téléphone</th>
                  <th className="px-3 py-2.5 text-right font-medium">Commandes</th>
                  <th className="px-3 py-2.5 text-right font-medium">Commandé</th>
                  <th className="px-3 py-2.5 text-right font-medium">Payé</th>
                  <th className="px-3 py-2.5 text-right font-medium">Reste à payer</th>
                  <th className="px-3 py-2.5 text-right font-medium">dont anciennes</th>
                  <th className="px-4 py-2.5 font-medium">Dernière commande</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {list.map((c) => (
                  <tr key={c.id} className="group relative hover:bg-surface/70">
                    <td className="max-w-[260px] px-4 py-3">
                      <Link href={`/clients/${c.id}`} transitionTypes={["nav"]} className="block truncate font-semibold text-ink after:absolute after:inset-0">
                        {c.name}
                      </Link>
                      {c.city ? <span className="block truncate text-[12px] text-muted">{c.city}</span> : null}
                    </td>
                    <td className="tnum whitespace-nowrap px-3 py-3 text-ink-2">
                      {c.phone ? (
                        <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="relative z-[1] inline-flex items-center gap-1.5 hover:text-accent">
                          <Phone className="size-3.5" /> {c.phone}
                        </a>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </td>
                    <td className="tnum px-3 py-3 text-right text-ink-2">{c.orderCount}</td>
                    <td className="tnum whitespace-nowrap px-3 py-3 text-right">{money(c.ordered)}</td>
                    <td className="tnum whitespace-nowrap px-3 py-3 text-right text-paid">{money(c.paid)}</td>
                    <td className={cn("tnum whitespace-nowrap px-3 py-3 text-right font-semibold", debtOf(c) > EPS ? "text-debt" : "text-faint")}>{debtOf(c) > EPS ? money(debtOf(c)) : "0"}</td>
                    <td className={cn("tnum whitespace-nowrap px-3 py-3 text-right", c.oldDebt > EPS ? "font-medium text-debt" : "text-faint")}>{c.oldDebt > EPS ? money(c.oldDebt) : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-2" title={c.lastOrderDate ? fmtDate(c.lastOrderDate, "short") : undefined}>
                      {sinceText(c.lastOrderDate, L.today)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Page>
  );
}

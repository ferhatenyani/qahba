"use client";

import * as React from "react";
import { Check, ChevronLeft, ChevronRight, MapPin, Plus, Route } from "lucide-react";
import { Button, Empty, Segmented, cn } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { DataTable, BulkButton, type Preset } from "@/components/table/data-table";
import type { Column } from "@/components/table/types";
import { PageHeader } from "@/components/app/shell";
import { spec, useApp } from "@/components/app/provider";
import { setVisitStatus } from "@/server/actions";
import { addDays, date as fmtDate, money, parseISO, toISO } from "@/lib/format";
import { VISIT_STATUS } from "@/lib/labels";
import type { VisitRow } from "@/lib/types";

type Suggestion = { id: number; name: string; city: string | null; wilaya: string | null; balance: number; overdue: number; lastVisitDate: string | null; lastOrderDate: string | null };

const DAY = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const DAYNUM = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

function mondayOf(iso: string) {
  const d = parseISO(iso);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toISO(d);
}

export function VisitsView({ visits, suggestions }: { visits: VisitRow[]; suggestions: Suggestion[] }) {
  const { open, lookups, mutated } = useApp();
  const today = lookups.today;
  const [mode, setMode] = React.useState<"week" | "list">("week");
  const [week, setWeek] = React.useState(mondayOf(today));
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const byDay = React.useMemo(() => {
    const m = new Map<string, VisitRow[]>();
    for (const v of visits) {
      const arr = m.get(v.date) ?? [];
      arr.push(v);
      m.set(v.date, arr);
    }
    for (const arr of m.values()) arr.sort((a, b) => (a.clientCity ?? "").localeCompare(b.clientCity ?? "", "fr") || a.clientName.localeCompare(b.clientName, "fr"));
    return m;
  }, [visits]);
  const weekCount = days.reduce((n, d) => n + (byDay.get(d)?.filter((v) => v.status !== "annulee").length ?? 0), 0);
  const weekDone = days.reduce((n, d) => n + (byDay.get(d)?.filter((v) => v.status === "faite").length ?? 0), 0);

  const markDone = async (id: number, done: boolean) => {
    if (report(await setVisitStatus([id], done ? "faite" : "prevue"))) mutated();
  };

  const grouped = React.useMemo(() => {
    const m = new Map<string, Suggestion[]>();
    for (const s of suggestions) {
      const k = s.city || s.wilaya || "Sans ville";
      const arr = m.get(k) ?? [];
      arr.push(s);
      m.set(k, arr);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [suggestions]);

  const columns = React.useMemo<Column<VisitRow>[]>(
    () => [
      { id: "date", header: "Date", type: "date", value: (r) => r.date, width: 130, mobile: "subtitle" },
      { id: "client", header: "Client", type: "text", value: (r) => r.clientName, width: 220, mobile: "title" },
      { id: "city", header: "Ville", type: "enum", value: (r) => r.clientCity, width: 140, mobile: "subtitle" },
      { id: "wilaya", header: "Wilaya", type: "enum", value: (r) => r.clientWilaya, width: 130, hidden: true },
      { id: "status", header: "État", type: "enum", value: (r) => r.status, options: VISIT_STATUS, width: 120, mobile: "badge" },
      { id: "balance", header: "Solde client", type: "money", value: (r) => r.clientBalance, cell: (r) => (r.clientBalance > 0.005 ? <span className="tnum text-debt">{money(r.clientBalance)}</span> : <span className="text-faint">—</span>), width: 130, mobile: "amount" },
      { id: "notes", header: "Note", type: "text", value: (r) => r.notes, width: 240 },
    ],
    [],
  );
  const presets = React.useMemo<Preset<VisitRow>[]>(
    () => [
      { id: "upcoming", label: "À venir", test: (r) => r.status === "prevue" && r.date >= today },
      { id: "missed", label: "Passées non faites", test: (r) => r.status === "prevue" && r.date < today },
      { id: "done", label: "Faites", test: (r) => r.status === "faite" },
    ],
    [today],
  );

  return (
    <>
      <PageHeader
        title="Tournées"
        description={`Cette semaine : ${weekDone} visite${weekDone > 1 ? "s" : ""} faite${weekDone > 1 ? "s" : ""} sur ${weekCount}`}
        actions={
          <Button variant="primary" onClick={() => open(spec("visit-form"))}>
            <Plus /> Planifier
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "week", label: "Semaine" },
            { value: "list", label: "Liste" },
          ]}
        />
        {mode === "week" ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Semaine précédente" onClick={() => setWeek(addDays(week, -7))}>
              <ChevronLeft />
            </Button>
            <span className="tnum min-w-[150px] text-center text-sm font-medium">
              {DAYNUM.format(parseISO(days[0]))} au {DAYNUM.format(parseISO(days[6]))}
            </span>
            <Button variant="ghost" size="icon" aria-label="Semaine suivante" onClick={() => setWeek(addDays(week, 7))}>
              <ChevronRight />
            </Button>
            {week !== mondayOf(today) ? (
              <Button size="sm" onClick={() => setWeek(mondayOf(today))}>
                Aujourd&apos;hui
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {mode === "week" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-2 md:grid-cols-7 md:gap-0 md:overflow-hidden md:rounded-md md:border md:border-rule">
            {days.map((d, i) => {
              const list = byDay.get(d) ?? [];
              const isToday = d === today;
              return (
                <div key={d} className={cn("flex min-h-[64px] flex-col rounded-md border border-rule md:min-h-[360px] md:rounded-none md:border-0", i > 0 && "md:border-l md:border-rule", isToday && "bg-accent-soft/40")}>
                  <div className="flex items-center justify-between px-3 py-2 md:flex-col md:items-start md:gap-0.5">
                    <span className={cn("text-[13px] font-semibold capitalize", isToday ? "text-accent" : "text-ink")}>
                      {DAY.format(parseISO(d)).replace(".", "")} {Number(d.slice(8))}
                    </span>
                    <span className="text-[12px] text-muted">{list.length ? `${list.length} visite${list.length > 1 ? "s" : ""}` : ""}</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 px-2 pb-2">
                    {list.map((v) => (
                      <div
                        key={v.id}
                        className={cn(
                          "group relative rounded-sm border bg-bg px-2.5 py-2",
                          v.status === "faite" ? "border-rule" : v.status === "annulee" ? "border-rule opacity-50" : d < today ? "border-due/50" : "border-rule-strong",
                        )}
                      >
                        <button type="button" onClick={() => open(spec("visit-form", v.id))} className="block w-full pr-7 text-left">
                          <span className={cn("line-clamp-2 block text-[13px] font-medium leading-snug", v.status === "faite" && "text-muted line-through")}>{v.clientName}</span>
                          <span className="block truncate text-[12px] text-muted">{v.clientCity ?? " "}</span>
                          {v.clientBalance > 0.005 ? <span className="tnum block whitespace-nowrap text-[12px] font-medium text-debt">{money(v.clientBalance)}</span> : null}
                        </button>
                        {v.status !== "annulee" ? (
                          <button
                            type="button"
                            aria-label={v.status === "faite" ? "Marquer comme non faite" : "Marquer comme faite"}
                            onClick={() => markDone(v.id, v.status !== "faite")}
                            className={cn(
                              "absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full border",
                              v.status === "faite" ? "border-paid bg-paid text-white" : "border-rule-strong text-transparent hover:border-paid hover:text-paid",
                            )}
                          >
                            <Check className="size-3.5" strokeWidth={3} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => open(spec("visit-form", "new", { date: d }))}
                      className="flex h-8 items-center justify-center gap-1 rounded-sm text-[12px] font-medium text-faint hover:bg-surface hover:text-accent"
                    >
                      <Plus className="size-3.5" /> Ajouter
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="flex flex-col gap-3">
            <div>
              <h2 className="text-[15px] font-semibold">À visiter bientôt</h2>
              <p className="text-[13px] text-muted">Clients qui vous doivent de l&apos;argent ou que vous n&apos;avez pas vus depuis 30 jours.</p>
            </div>
            {grouped.length === 0 ? (
              <p className="text-sm text-muted">Tout le monde a une visite prévue.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {grouped.map(([city, list]) => (
                  <div key={city}>
                    <p className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-faint">
                      <MapPin className="size-3.5" /> {city}
                    </p>
                    <ul className="divide-y divide-rule rounded-md border border-rule">
                      {list.slice(0, 8).map((s) => (
                        <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(spec("client", s.id))}>
                            <span className="block truncate text-[13px] font-medium">{s.name}</span>
                            <span className="block truncate text-[12px] text-muted">
                              {s.balance > 0.005 ? <span className={s.overdue > 0 ? "text-debt" : ""}>doit {money(s.balance)}</span> : null}
                              {s.balance > 0.005 ? ", " : ""}
                              {s.lastVisitDate ? `vu le ${fmtDate(s.lastVisitDate)}` : "jamais visité"}
                            </span>
                          </button>
                          <Button size="sm" variant="ghost" onClick={() => open(spec("visit-form", "new", { client: s.id }))}>
                            Planifier
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <DataTable
          tableId="visits"
          title="Visites"
          rows={visits}
          columns={columns}
          presets={presets}
          defaultSort={{ col: "date", dir: "desc" }}
          onOpen={(r) => open(spec("visit-form", r.id))}
          entity="visit"
          bulk={(sel, clear) => (
            <BulkButton icon={<Check />} label="Faites" onClick={async () => { if (report(await setVisitStatus(sel.map((s) => s.id), "faite"))) { mutated(); clear(); } }} />
          )}
          empty={<Empty icon={<Route />} title="Aucune visite" text="Planifiez vos passages en magasin pour préparer vos tournées." />}
        />
      )}
    </>
  );
}

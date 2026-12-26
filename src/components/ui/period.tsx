"use client";

import * as React from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths, daysBetween, endOfMonth, endOfYear, parseISO, startOfMonth, startOfWeek, startOfYear, toISO, todayISO } from "@/lib/dates";
import { capitalize } from "@/lib/format";
import { Button, cn } from "./core";
import { Drawer, Popover, PopoverContent, PopoverTrigger } from "./overlay";

/* ------------------------------------------------------------------
   Period = a preset ("Ce mois-ci") or a custom range. Dates are inclusive.
   from/to null means "no limit" (preset "Tout").
   ------------------------------------------------------------------ */

export type PresetKey = "today" | "yesterday" | "week" | "last7" | "month" | "lastMonth" | "last3m" | "year" | "lastYear" | "all";
export type Period = { key: PresetKey | "custom"; from: string | null; to: string | null };

export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "today", label: "Aujourd'hui" },
  { key: "yesterday", label: "Hier" },
  { key: "week", label: "Cette semaine" },
  { key: "last7", label: "7 derniers jours" },
  { key: "month", label: "Ce mois-ci" },
  { key: "lastMonth", label: "Mois dernier" },
  { key: "last3m", label: "3 derniers mois" },
  { key: "year", label: "Cette année" },
  { key: "lastYear", label: "Année dernière" },
  { key: "all", label: "Tout" },
];

export function presetRange(key: PresetKey, today = todayISO()): { from: string | null; to: string | null } {
  switch (key) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "week":
      return { from: startOfWeek(today), to: addDays(startOfWeek(today), 6) };
    case "last7":
      return { from: addDays(today, -6), to: today };
    case "month":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "lastMonth": {
      const m = addMonths(startOfMonth(today), -1);
      return { from: m, to: endOfMonth(m) };
    }
    case "last3m":
      return { from: addDays(addMonths(today, -3), 1), to: today };
    case "year":
      return { from: startOfYear(today), to: endOfYear(today) };
    case "lastYear": {
      const y = `${Number(today.slice(0, 4)) - 1}-06-01`;
      return { from: startOfYear(y), to: endOfYear(y) };
    }
    case "all":
      return { from: null, to: null };
  }
}

export function preset(key: PresetKey, today = todayISO()): Period {
  return { key, ...presetRange(key, today) };
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const WEEKDAYS = ["lu", "ma", "me", "je", "ve", "sa", "di"];

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });

function shortDay(iso: string, withYear: boolean) {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ""}`;
}

/** "Décembre 2026", "3 – 18 déc. 2026", "lun. 3 déc."… */
export function rangeText(from: string | null, to: string | null, today = todayISO()) {
  if (!from && !to) return "Depuis le début";
  if (!from) return `Jusqu'au ${shortDay(to!, true)}`;
  if (!to) return `Depuis le ${shortDay(from, true)}`;
  if (from === to) {
    if (from === today) return "Aujourd'hui";
    if (from === addDays(today, -1)) return "Hier";
    return capitalize(dayFmt.format(parseISO(from)).replace(".", "")) + (from.slice(0, 4) !== today.slice(0, 4) ? ` ${from.slice(0, 4)}` : "");
  }
  if (from === startOfMonth(from) && to === endOfMonth(from)) return capitalize(`${MONTHS[parseISO(from).getMonth()]} ${from.slice(0, 4)}`);
  if (from === startOfYear(from) && to === endOfYear(from)) return `Année ${from.slice(0, 4)}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  if (sameYear && from.slice(0, 7) === to.slice(0, 7)) return `${parseISO(from).getDate()} – ${shortDay(to, true)}`;
  return `${shortDay(from, !sameYear)} – ${shortDay(to, true)}`;
}

export function periodTitle(p: Period, today = todayISO()) {
  if (p.key !== "custom") return PRESETS.find((x) => x.key === p.key)!.label;
  return rangeText(p.from, p.to, today);
}

/** ◀ ▶: move by the period's own size (a day, a month, a year or the range length). */
export function shiftPeriod(p: Period, dir: 1 | -1): Period {
  if (!p.from || !p.to) return p;
  const { from, to } = p;
  if (from === startOfMonth(from) && to === endOfMonth(to)) {
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + (Number(to.slice(5, 7)) - Number(from.slice(5, 7))) + 1;
    const nf = addMonths(from, dir * months);
    return { key: "custom", from: nf, to: endOfMonth(addMonths(nf, months - 1)) };
  }
  const len = daysBetween(from, to) + 1;
  return { key: "custom", from: addDays(from, dir * len), to: addDays(to, dir * len) };
}

function useIsDesktop() {
  const [v, setV] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setV(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return v;
}

/* ------------------------------------------------------------------ */

export function PeriodPicker({
  value,
  onChange,
  className,
  presets = PRESETS.map((p) => p.key),
}: {
  value: Period;
  onChange: (p: Period) => void;
  className?: string;
  presets?: PresetKey[];
}) {
  const today = todayISO();
  const desktop = useIsDesktop();
  const [open, setOpen] = React.useState(false);
  const canShift = !!value.from && !!value.to;
  const sub = value.key === "custom" || value.key === "all" ? null : rangeText(value.from, value.to, today);

  const trigger = (
    <button
      type="button"
      onClick={desktop ? undefined : () => setOpen(true)}
      className="flex h-11 min-w-0 flex-1 items-center gap-2.5 px-3 text-left hover:bg-surface md:h-9 md:flex-none"
    >
      <CalendarRange className="size-[18px] shrink-0 text-accent md:size-4" />
      <span className="min-w-0 truncate">
        <span className="font-semibold text-ink">{periodTitle(value, today)}</span>
        {sub && sub !== periodTitle(value, today) ? <span className="ml-1.5 text-muted">{sub}</span> : null}
      </span>
    </button>
  );

  const panel = (
    <PeriodPanel
      key={open ? "o" : "c"}
      initial={value}
      presets={presets}
      desktop={desktop}
      onCancel={() => setOpen(false)}
      onApply={(p) => {
        onChange(p);
        setOpen(false);
      }}
    />
  );

  return (
    <div className={cn("flex h-11 items-stretch overflow-hidden rounded-md border border-rule-strong bg-bg text-[15px] md:h-9 md:rounded-sm md:text-sm", className)}>
      <button
        type="button"
        aria-label="Période précédente"
        disabled={!canShift}
        onClick={() => onChange(shiftPeriod(value, -1))}
        className="flex w-11 shrink-0 items-center justify-center border-r border-rule text-muted hover:bg-surface hover:text-ink disabled:opacity-35 md:w-9"
      >
        <ChevronLeft className="size-[18px] md:size-4" />
      </button>
      {desktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent align="start" className="p-0">
            {panel}
          </PopoverContent>
        </Popover>
      ) : (
        <>
          {trigger}
          <Drawer open={open} onOpenChange={setOpen} title="Choisir la période">
            {panel}
          </Drawer>
        </>
      )}
      <button
        type="button"
        aria-label="Période suivante"
        disabled={!canShift}
        onClick={() => onChange(shiftPeriod(value, 1))}
        className="flex w-11 shrink-0 items-center justify-center border-l border-rule text-muted hover:bg-surface hover:text-ink disabled:opacity-35 md:w-9"
      >
        <ChevronRight className="size-[18px] md:size-4" />
      </button>
    </div>
  );
}

function PeriodPanel({
  initial,
  presets,
  desktop,
  onApply,
  onCancel,
}: {
  initial: Period;
  presets: PresetKey[];
  desktop: boolean;
  onApply: (p: Period) => void;
  onCancel: () => void;
}) {
  const today = todayISO();
  const [draft, setDraft] = React.useState<Period>(initial);
  const [pendingStart, setPendingStart] = React.useState<string | null>(null);
  const [hover, setHover] = React.useState<string | null>(null);
  const anchor = initial.to ?? initial.from ?? today;
  const [view, setView] = React.useState(() => {
    const d = parseISO(desktop ? startOfMonth(addMonths(anchor, -1)) : anchor);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [mode, setMode] = React.useState<"days" | "months">("days");

  const pickDay = (d: string) => {
    if (!pendingStart) {
      setPendingStart(d);
      setDraft({ key: "custom", from: d, to: d });
    } else {
      const [from, to] = d < pendingStart ? [d, pendingStart] : [pendingStart, d];
      setDraft({ key: "custom", from, to });
      setPendingStart(null);
      setHover(null);
    }
  };

  const pickMonth = (y: number, m: number) => {
    const from = toISO(new Date(y, m, 1));
    setDraft({ key: "custom", from, to: endOfMonth(from) });
    setPendingStart(null);
    setView(desktop ? { y: m === 0 ? y - 1 : y, m: (m + 11) % 12 } : { y, m });
    setMode("days");
  };

  // While choosing the end, show the range up to the hovered day.
  const shown = pendingStart && hover ? (hover < pendingStart ? { from: hover, to: pendingStart } : { from: pendingStart, to: hover }) : draft;

  const shift = (n: number) => {
    const d = new Date(view.y, view.m + n, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  const months = desktop ? [view, { y: view.m === 11 ? view.y + 1 : view.y, m: (view.m + 1) % 12 }] : [view];

  return (
    <div className="flex flex-col md:flex-row">
      {/* Presets */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-rule p-3 md:w-[176px] md:flex-col md:gap-0.5 md:overflow-visible md:border-b-0 md:border-r md:p-2">
        {presets.map((k) => {
          const on = draft.key === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => {
                const p = preset(k, today);
                setPendingStart(null);
                if (!desktop || k === "all") onApply(p);
                else {
                  setDraft(p);
                  if (p.from) {
                    const d = parseISO(startOfMonth(addMonths(p.to ?? p.from, -1)));
                    setView({ y: d.getFullYear(), m: d.getMonth() });
                  }
                }
              }}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-2 text-[14px] font-medium md:rounded-sm md:border-0 md:px-2.5 md:py-1.5 md:text-left md:text-[13px]",
                on ? "border-accent bg-accent-soft text-accent" : "border-rule-strong text-ink-2 hover:bg-surface md:text-ink",
              )}
            >
              {PRESETS.find((p) => p.key === k)!.label}
            </button>
          );
        })}
      </div>

      {/* Calendar */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between px-3 pt-3">
          <button type="button" aria-label="Précédent" onClick={() => (mode === "days" ? shift(-1) : setView((v) => ({ ...v, y: v.y - 1 })))} className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink md:size-8">
            <ChevronLeft className="size-4" />
          </button>
          <div className="flex flex-1 justify-around">
            {mode === "days" ? (
              months.map((mv) => (
                <button key={`${mv.y}-${mv.m}`} type="button" onClick={() => setMode("months")} className="rounded-md px-2 py-1 text-[15px] font-semibold capitalize text-ink hover:bg-surface md:text-sm" title="Choisir un mois entier">
                  {MONTHS[mv.m]} {mv.y}
                </button>
              ))
            ) : (
              <span className="px-2 py-1 text-[15px] font-semibold md:text-sm">{view.y}</span>
            )}
          </div>
          <button type="button" aria-label="Suivant" onClick={() => (mode === "days" ? shift(1) : setView((v) => ({ ...v, y: v.y + 1 })))} className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink md:size-8">
            <ChevronRight className="size-4" />
          </button>
        </div>

        {mode === "days" ? (
          <div className="flex gap-4 px-3 pb-2" onMouseLeave={() => setHover(null)}>
            {months.map((mv) => (
              <MonthGrid key={`${mv.y}-${mv.m}`} y={mv.y} m={mv.m} today={today} from={shown.from} to={shown.to} onPick={pickDay} onHover={pendingStart ? setHover : undefined} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 px-3 pb-3 pt-2 md:w-[560px] md:grid-cols-4">
            {MONTHS.map((name, m) => {
              const from = toISO(new Date(view.y, m, 1));
              const on = draft.from === from && draft.to === endOfMonth(from);
              const isNow = today.slice(0, 7) === from.slice(0, 7);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => pickMonth(view.y, m)}
                  className={cn(
                    "h-12 rounded-md border text-[14px] font-medium capitalize md:h-11 md:text-[13px]",
                    on ? "border-accent bg-accent text-white" : isNow ? "border-accent-line text-accent hover:bg-accent-soft" : "border-rule text-ink hover:bg-surface",
                  )}
                >
                  {name}
                </button>
              );
            })}
          </div>
        )}

        <div className="pb-safe flex items-center gap-2 border-t border-rule px-3 py-3">
          <p className="tnum min-w-0 flex-1 truncate text-[14px] text-muted md:text-[13px]">
            {pendingStart ? "Choisissez le dernier jour" : rangeText(draft.from, draft.to, today)}
          </p>
          <Button size="sm" variant="ghost" onClick={onCancel} className="hidden md:inline-flex">
            Annuler
          </Button>
          <Button
            variant="primary"
            className="h-11 px-5 md:h-8 md:px-3"
            onClick={() => {
              const f = draft.from && draft.to && draft.from > draft.to ? { ...draft, from: draft.to, to: draft.from } : draft;
              onApply(f);
            }}
          >
            Appliquer
          </Button>
        </div>
      </div>
    </div>
  );
}

function MonthGrid({
  y,
  m,
  today,
  from,
  to,
  onPick,
  onHover,
}: {
  y: number;
  m: number;
  today: string;
  from: string | null;
  to: string | null;
  onPick: (d: string) => void;
  onHover?: (d: string) => void;
}) {
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(toISO(new Date(y, m, d)));
  while (cells.length % 7) cells.push(null);

  return (
    <div className="w-[308px] md:w-[266px]">
      <div className="grid grid-cols-7 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1.5 pt-1 text-[12px] font-medium text-faint md:text-[11px]">
            {w}
          </span>
        ))}
        {cells.map((c, i) => {
          if (!c) return <span key={`e${i}`} />;
          const inR = !!from && !!to && c >= from && c <= to;
          const isStart = c === from;
          const isEnd = c === to;
          const col = i % 7;
          return (
            <div
              key={c}
              className={cn(
                "relative flex h-11 items-center justify-center md:h-9",
                inR && "bg-accent-soft",
                inR && (isStart || col === 0) && "rounded-l-full",
                inR && (isEnd || col === 6) && "rounded-r-full",
              )}
            >
              <button
                type="button"
                onClick={() => onPick(c)}
                onMouseEnter={onHover ? () => onHover(c) : undefined}
                className={cn(
                  "tnum relative z-[1] size-11 rounded-full text-[15px] transition-colors md:size-9 md:text-[13px]",
                  isStart || isEnd ? "bg-accent font-semibold text-white" : inR ? "text-accent" : "text-ink hover:bg-surface",
                  c === today && !isStart && !isEnd && "font-semibold text-accent underline decoration-2 underline-offset-4",
                  c > today && !inR && "text-faint",
                )}
              >
                {Number(c.slice(8))}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Period kept per page for the browser session. */
export function usePeriod(storageKey: string, fallback: PresetKey) {
  const [p, setP] = React.useState<Period>(() => preset(fallback));
  React.useEffect(() => {
    try {
      const s = sessionStorage.getItem(`period:${storageKey}`);
      if (s) {
        const v = JSON.parse(s) as Period;
        // Presets are recomputed so "Ce mois-ci" stays this month.
        setP(v.key === "custom" ? v : preset(v.key));
      }
    } catch {}
  }, [storageKey]);
  const set = React.useCallback(
    (v: Period) => {
      setP(v);
      try {
        sessionStorage.setItem(`period:${storageKey}`, JSON.stringify(v));
      } catch {}
    },
    [storageKey],
  );
  return [p, set] as const;
}

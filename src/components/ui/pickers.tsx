"use client";

import * as React from "react";
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn, inputClass, useFieldId } from "./core";
import { Popover, PopoverContent, PopoverTrigger } from "./overlay";
import { date as fmtDate, normalize, parseISO, toISO, todayISO } from "@/lib/format";

/* ---------------- Combobox (searchable single select) ---------------- */

export type ComboOption = {
  value: string;
  label: string;
  sub?: string;
  right?: React.ReactNode;
  keywords?: string;
};

export function Combobox({
  value,
  onChange,
  options,
  placeholder = "Choisir…",
  searchPlaceholder = "Rechercher…",
  emptyText = "Aucun résultat",
  className,
  id,
  clearable,
  footer,
  size = "md",
  autoOpen,
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  id?: string;
  clearable?: boolean;
  footer?: (close: () => void, query: string) => React.ReactNode;
  size?: "sm" | "md";
  autoOpen?: boolean;
}) {
  const fieldId = useFieldId(id);
  const [open, setOpen] = React.useState(!!autoOpen);
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  const filtered = React.useMemo(() => {
    const nq = normalize(q);
    const res = nq
      ? options.filter((o) => normalize(`${o.label} ${o.sub ?? ""} ${o.keywords ?? ""}`).includes(nq))
      : options;
    return res.slice(0, 150);
  }, [q, options]);

  React.useEffect(() => setActive(0), [q, open]);
  React.useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setQ("");
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
      <PopoverTrigger asChild>
        <button
          id={fieldId}
          type="button"
          className={cn(
            inputClass,
            "flex items-center justify-between gap-2 text-left",
            size === "sm" && "h-8 text-[13px] md:h-8",
            !selected && "text-faint",
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate">
            {selected ? (
              <>
                <span className="text-ink">{selected.label}</span>
                {selected.sub ? <span className="ml-2 text-[13px] text-muted">{selected.sub}</span> : null}
              </>
            ) : (
              placeholder
            )}
          </span>
          {clearable && selected ? (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Effacer"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              className="flex size-5 items-center justify-center rounded-[4px] text-faint hover:bg-surface hover:text-ink"
            >
              <X className="size-3.5" />
            </span>
          ) : (
            <ChevronDown className="size-4 shrink-0 text-muted" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0">
        <div className="flex items-center gap-2 border-b border-rule px-3">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full bg-transparent text-[15px] outline-none md:text-sm"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, filtered.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (filtered[active]) pick(filtered[active].value);
              }
            }}
          />
        </div>
        <div ref={listRef} role="listbox" className="max-h-[300px] overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">{emptyText}</p>
          ) : (
            filtered.map((o, i) => (
              <button
                type="button"
                key={o.value}
                data-idx={i}
                role="option"
                aria-selected={o.value === value}
                onMouseMove={() => setActive(i)}
                onClick={() => pick(o.value)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-sm",
                  i === active && "bg-surface",
                )}
              >
                <span className="flex w-4 shrink-0 justify-center text-accent">
                  {o.value === value ? <Check className="size-4" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{o.label}</span>
                  {o.sub ? <span className="block truncate text-[12px] text-muted">{o.sub}</span> : null}
                </span>
                {o.right ? <span className="shrink-0 text-[13px]">{o.right}</span> : null}
              </button>
            ))
          )}
        </div>
        {footer ? <div className="border-t border-rule p-1">{footer(() => setOpen(false), q)}</div> : null}
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Multi select (checkbox list in a popover) ---------------- */

export function MultiPick({
  values,
  onChange,
  options,
  placeholder = "Choisir…",
  className,
}: {
  values: string[];
  onChange: (v: string[]) => void;
  options: { value: string; label: string; sub?: string }[];
  placeholder?: string;
  className?: string;
}) {
  const fieldId = useFieldId();
  const [q, setQ] = React.useState("");
  const filtered = options.filter((o) => normalize(`${o.label} ${o.sub ?? ""}`).includes(normalize(q))).slice(0, 200);
  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button id={fieldId} type="button" className={cn(inputClass, "flex items-center justify-between gap-2 text-left", !values.length && "text-faint", className)}>
          <span className="truncate">
            {values.length === 0
              ? placeholder
              : values.length <= 2
                ? values.map((v) => options.find((o) => o.value === v)?.label ?? v).join(", ")
                : `${values.length} sélectionnés`}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0">
        {options.length > 8 ? (
          <div className="flex items-center gap-2 border-b border-rule px-3">
            <Search className="size-4 text-faint" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" className="h-10 w-full bg-transparent text-sm outline-none" />
          </div>
        ) : null}
        <div className="max-h-[300px] overflow-y-auto p-1">
          {filtered.map((o) => {
            const on = values.includes(o.value);
            return (
              <button key={o.value} type="button" onClick={() => toggle(o.value)} className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-sm hover:bg-surface">
                <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-[4px] border", on ? "border-accent bg-accent text-white" : "border-rule-strong")}>
                  {on ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.sub ? <span className="text-[12px] text-muted">{o.sub}</span> : null}
              </button>
            );
          })}
          {filtered.length === 0 ? <p className="px-3 py-5 text-center text-sm text-muted">Aucun résultat</p> : null}
        </div>
        {values.length ? (
          <div className="flex justify-between border-t border-rule px-2 py-1.5">
            <span className="px-1 py-1 text-[12px] text-muted">{values.length} sélectionné(s)</span>
            <button type="button" onClick={() => onChange([])} className="rounded-[5px] px-2 py-1 text-[13px] text-accent hover:bg-accent-soft">
              Tout effacer
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Date picker ---------------- */

const WEEKDAYS = ["lu", "ma", "me", "je", "ve", "sa", "di"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function CalendarGrid({ value, onPick, min }: { value: string | null; onPick: (iso: string) => void; min?: string }) {
  const today = todayISO();
  const initial = value ? parseISO(value) : parseISO(today);
  const [view, setView] = React.useState({ y: initial.getFullYear(), m: initial.getMonth() });
  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toISO(new Date(view.y, view.m, d)));
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => {
    const d = new Date(view.y, view.m + n, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  return (
    <div className="w-[280px] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Mois précédent" onClick={() => shift(-1)} className="flex size-8 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink">
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm font-semibold capitalize text-ink">
          {MONTHS[view.m]} {view.y}
        </span>
        <button type="button" aria-label="Mois suivant" onClick={() => shift(1)} className="flex size-8 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1 text-[11px] font-medium text-faint">
            {w}
          </span>
        ))}
        {cells.map((c, i) =>
          c ? (
            <button
              key={c}
              type="button"
              disabled={!!min && c < min}
              onClick={() => onPick(c)}
              className={cn(
                "tnum h-9 rounded-[6px] text-[13px] transition-colors disabled:opacity-30",
                c === value ? "bg-accent font-semibold text-white" : "text-ink hover:bg-surface",
                c === today && c !== value && "font-semibold text-accent shadow-[inset_0_0_0_1px_var(--accent-line)]",
              )}
            >
              {Number(c.slice(8))}
            </button>
          ) : (
            <span key={`e${i}`} />
          ),
        )}
      </div>
    </div>
  );
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Choisir une date",
  clearable,
  className,
  id,
  size = "md",
  quick,
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  placeholder?: string;
  clearable?: boolean;
  className?: string;
  id?: string;
  size?: "sm" | "md";
  quick?: { label: string; value: string }[];
}) {
  const [open, setOpen] = React.useState(false);
  const fieldId = useFieldId(id);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={fieldId}
          type="button"
          className={cn(inputClass, "flex items-center gap-2 text-left", size === "sm" && "h-8 text-[13px] md:h-8", !value && "text-faint", className)}
        >
          <Calendar className="size-4 shrink-0 text-muted" />
          <span className="tnum min-w-0 flex-1 truncate">{value ? fmtDate(value, "num") : placeholder}</span>
          {clearable && value ? (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Effacer la date"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              className="flex size-5 items-center justify-center rounded-[4px] text-faint hover:bg-surface hover:text-ink"
            >
              <X className="size-3.5" />
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0">
        <CalendarGrid
          value={value ?? null}
          onPick={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
        <div className="flex flex-wrap gap-1 border-t border-rule p-2">
          {(quick ?? [{ label: "Aujourd'hui", value: todayISO() }]).map((qk) => (
            <button
              key={qk.label}
              type="button"
              onClick={() => {
                onChange(qk.value);
                setOpen(false);
              }}
              className="rounded-[5px] px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft"
            >
              {qk.label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Tag input ---------------- */

export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Ajouter une étiquette…",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}) {
  const fieldId = useFieldId();
  const [q, setQ] = React.useState("");
  const [focus, setFocus] = React.useState(false);
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setQ("");
  };
  const sugg = suggestions.filter((s) => !value.includes(s) && normalize(s).includes(normalize(q))).slice(0, 8);
  return (
    <div className="relative">
      <div
        className={cn(
          "flex min-h-10 flex-wrap items-center gap-1.5 rounded-sm border border-rule-strong bg-bg px-2 py-1.5 md:min-h-9",
          focus && "border-accent ring-[3px] ring-accent/15",
        )}
      >
        {value.map((t) => (
          <span key={t} className="inline-flex h-6 items-center gap-1 rounded-[5px] bg-surface-2 pl-2 pr-1 text-[13px] text-ink">
            {t}
            <button type="button" aria-label={`Retirer ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="flex size-4 items-center justify-center rounded-[3px] text-muted hover:bg-rule-strong hover:text-ink">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={fieldId}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(q);
            } else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
          }}
          placeholder={value.length ? "" : placeholder}
          className="h-6 min-w-[120px] flex-1 bg-transparent text-[15px] outline-none md:text-sm"
        />
      </div>
      {focus && (sugg.length > 0 || q) ? (
        <div className="float-in absolute left-0 right-0 top-full z-[75] mt-1.5 rounded-md bg-bg p-1 shadow-elev" data-state="open">
          {q && !suggestions.includes(q.trim()) ? (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(q)} className="flex w-full rounded-[6px] px-2.5 py-2 text-left text-sm hover:bg-surface">
              Créer « {q.trim()} »
            </button>
          ) : null}
          {sugg.map((s) => (
            <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)} className="flex w-full rounded-[6px] px-2.5 py-2 text-left text-sm hover:bg-surface">
              {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

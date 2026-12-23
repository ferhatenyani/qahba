"use client";

import * as React from "react";
import { ChevronLeft, ListFilter, Plus, X } from "lucide-react";
import { Button, Checkbox, Input, NumberInput, cn, toNumber } from "@/components/ui/core";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { DatePicker } from "@/components/ui/pickers";
import { DATE_PRESETS, defaultFilterFor, filterLabel, isFilterActive, type Column, type Filter } from "./types";

export function FilterEditor<T>({
  col,
  filter,
  onChange,
  options,
}: {
  col: Column<T>;
  filter: Filter;
  onChange: (f: Filter) => void;
  options?: { value: string; label: string }[];
}) {
  if (filter.kind === "text")
    return (
      <Input
        autoFocus
        value={filter.q}
        placeholder={`${col.header} contient…`}
        onChange={(e) => onChange({ ...filter, q: e.target.value })}
      />
    );
  if (filter.kind === "range")
    return (
      <div className="grid grid-cols-2 gap-2">
        <div>
          <p className="mb-1 text-[12px] text-muted">Minimum</p>
          <NumberInput value={filter.min ?? ""} onChange={(v) => onChange({ ...filter, min: v === "" ? null : toNumber(v) })} />
        </div>
        <div>
          <p className="mb-1 text-[12px] text-muted">Maximum</p>
          <NumberInput value={filter.max ?? ""} onChange={(v) => onChange({ ...filter, max: v === "" ? null : toNumber(v) })} />
        </div>
      </div>
    );
  if (filter.kind === "dates")
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...filter, preset: p.id, from: null, to: null })}
              className={cn(
                "h-7 rounded-[6px] border px-2 text-[12px] font-medium",
                filter.preset === p.id ? "border-accent bg-accent-soft text-accent" : "border-rule text-ink-2 hover:bg-surface",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="mb-1 text-[12px] text-muted">Du</p>
            <DatePicker size="sm" clearable value={filter.preset ? null : filter.from} onChange={(v) => onChange({ ...filter, preset: undefined, from: v })} placeholder="Début" />
          </div>
          <div>
            <p className="mb-1 text-[12px] text-muted">Au</p>
            <DatePicker size="sm" clearable value={filter.preset ? null : filter.to} onChange={(v) => onChange({ ...filter, preset: undefined, to: v })} placeholder="Fin" />
          </div>
        </div>
      </div>
    );
  if (filter.kind === "in") {
    const opts = options ?? col.options ?? [];
    const all = opts.length > 0 && filter.values.length === opts.length;
    return (
      <div className="flex flex-col">
        {opts.length > 1 ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-1.5 py-1.5 text-[13px] text-muted hover:bg-surface">
            <Checkbox
              checked={all ? true : filter.values.length ? "indeterminate" : false}
              onCheckedChange={() => onChange({ ...filter, values: all ? [] : opts.map((o) => o.value) })}
            />
            Tout sélectionner
          </label>
        ) : null}
        <div className="max-h-[240px] overflow-y-auto">
          {opts.map((o) => {
            const on = filter.values.includes(o.value);
            return (
              <label key={o.value} className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-1.5 py-1.5 text-sm hover:bg-surface">
                <Checkbox
                  checked={on}
                  onCheckedChange={() =>
                    onChange({ ...filter, values: on ? filter.values.filter((v) => v !== o.value) : [...filter.values, o.value] })
                  }
                />
                <span className="truncate">{o.label}</span>
              </label>
            );
          })}
          {opts.length === 0 ? <p className="py-3 text-center text-sm text-muted">Aucune valeur</p> : null}
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-1">
      {[true, false].map((b) => (
        <button
          key={String(b)}
          type="button"
          onClick={() => onChange({ ...filter, value: b } as Filter)}
          className={cn(
            "h-8 flex-1 rounded-[6px] border text-sm font-medium",
            filter.kind === "bool" && filter.value === b ? "border-accent bg-accent-soft text-accent" : "border-rule hover:bg-surface",
          )}
        >
          {b ? "Oui" : "Non"}
        </button>
      ))}
    </div>
  );
}

/** Value options for enum/tags columns are derived from data when not given. */
export function optionsFor<T>(col: Column<T>, rows: T[]) {
  if (col.options) return col.options;
  const set = new Set<string>();
  for (const r of rows) {
    const v = col.value(r);
    if (Array.isArray(v)) v.forEach((x) => x && set.add(String(x)));
    else if (v != null && v !== "") set.add(String(v));
  }
  return [...set].sort((a, b) => a.localeCompare(b, "fr")).map((v) => ({ value: v, label: v }));
}

export function FilterBar<T>({
  columns,
  rows,
  filters,
  onChange,
}: {
  columns: Column<T>[];
  rows: T[];
  filters: Filter[];
  onChange: (f: Filter[]) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [picking, setPicking] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Filter | null>(null);
  const filterable = columns.filter((c) => c.filterable !== false);
  const colOf = (id: string) => columns.find((c) => c.id === id);

  const startWith = (col: Column<T>) => {
    const existing = filters.find((f) => f.col === col.id);
    setPicking(col.id);
    setDraft(existing ?? defaultFilterFor(col));
  };

  const commit = (f: Filter | null) => {
    if (!f) return;
    const rest = filters.filter((x) => x.col !== f.col);
    onChange(isFilterActive(f) ? [...rest, f] : rest);
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            if (draft) commit(draft);
            setPicking(null);
            setDraft(null);
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="secondary" size="md" className="gap-1.5">
            <ListFilter />
            <span className="hidden sm:inline">Filtrer</span>
            {filters.length ? (
              <span className="tnum flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-white">{filters.length}</span>
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-0" align="start">
          {!picking ? (
            <div className="p-1">
              <p className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-faint">Filtrer par</p>
              <div className="max-h-[340px] overflow-y-auto">
                {filterable.map((c) => {
                  const active = filters.some((f) => f.col === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => startWith(c)}
                      className="flex h-9 w-full items-center justify-between rounded-[6px] px-2.5 text-left text-sm hover:bg-surface md:h-8"
                    >
                      <span className={cn(active && "font-medium text-accent")}>{c.header}</span>
                      {active ? <span className="size-1.5 rounded-full bg-accent" /> : null}
                    </button>
                  );
                })}
              </div>
              {filters.length ? (
                <div className="border-t border-rule p-1">
                  <button type="button" onClick={() => onChange([])} className="h-8 w-full rounded-[6px] px-2.5 text-left text-[13px] text-debt hover:bg-debt-soft">
                    Retirer tous les filtres
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1 border-b border-rule px-1.5 py-1.5">
                <button
                  type="button"
                  aria-label="Retour"
                  onClick={() => {
                    if (draft) commit(draft);
                    setPicking(null);
                    setDraft(null);
                  }}
                  className="flex size-8 items-center justify-center rounded-[6px] text-muted hover:bg-surface"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-semibold">{colOf(picking)?.header}</span>
              </div>
              <div className="p-3">
                {draft && colOf(picking) ? (
                  <FilterEditor col={colOf(picking)!} filter={draft} onChange={setDraft} options={optionsFor(colOf(picking)!, rows)} />
                ) : null}
              </div>
              <div className="flex justify-end gap-2 border-t border-rule px-3 py-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onChange(filters.filter((f) => f.col !== picking));
                    setDraft(null);
                    setPicking(null);
                  }}
                >
                  Effacer
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    commit(draft);
                    setDraft(null);
                    setPicking(null);
                    setOpen(false);
                  }}
                >
                  Appliquer
                </Button>
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}

export function FilterChips<T>({
  columns,
  rows,
  filters,
  onChange,
}: {
  columns: Column<T>[];
  rows: T[];
  filters: Filter[];
  onChange: (f: Filter[]) => void;
}) {
  if (!filters.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {filters.map((f) => (
        <FilterChip
          key={f.col}
          col={columns.find((c) => c.id === f.col)}
          rows={rows}
          filter={f}
          onChange={(nf) => onChange(filters.map((x) => (x.col === f.col ? nf : x)).filter(isFilterActive))}
          onRemove={() => onChange(filters.filter((x) => x.col !== f.col))}
        />
      ))}
      <button type="button" onClick={() => onChange([])} className="h-7 rounded-[6px] px-2 text-[13px] text-muted hover:bg-surface hover:text-ink">
        Tout effacer
      </button>
    </div>
  );
}

function FilterChip<T>({
  col,
  rows,
  filter,
  onChange,
  onRemove,
}: {
  col: Column<T> | undefined;
  rows: T[];
  filter: Filter;
  onChange: (f: Filter) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = React.useState(filter);
  const [open, setOpen] = React.useState(false);
  if (!col) return null;
  return (
    <span className="inline-flex h-7 items-center overflow-hidden rounded-[6px] border border-accent-line bg-accent-soft text-[13px] text-accent">
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setDraft(filter);
          else onChange(draft);
        }}
      >
        <PopoverTrigger asChild>
          <button type="button" className="flex h-full items-center gap-1 pl-2 pr-1 hover:bg-accent/10">
            <span className="font-medium">{col.header}</span>
            <span className="max-w-[220px] truncate text-accent/85">{filterLabel(filter, col)}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-3">
          <FilterEditor col={col} filter={draft} onChange={setDraft} options={optionsFor(col, rows)} />
        </PopoverContent>
      </Popover>
      <button type="button" aria-label={`Retirer le filtre ${col.header}`} onClick={onRemove} className="flex h-full w-6 items-center justify-center hover:bg-accent/10">
        <X className="size-3.5" />
      </button>
    </span>
  );
}


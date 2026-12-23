import type * as React from "react";
import type { Tone } from "@/lib/labels";
import type { FieldDef } from "@/lib/types";
import { normalize, todayISO, addDays } from "@/lib/format";

export type ColType = "text" | "number" | "money" | "date" | "enum" | "tags" | "boolean";

export type Column<T> = {
  id: string;
  header: string;
  type: ColType;
  value: (row: T) => unknown;
  cell?: (row: T) => React.ReactNode;
  options?: { value: string; label: string; tone?: Tone }[];
  width?: number;
  hidden?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  exportValue?: (row: T) => string | number | null;
  mobile?: "title" | "subtitle" | "amount" | "badge";
  total?: boolean;
  field?: FieldDef; // custom column
};

export type Filter =
  | { col: string; kind: "text"; q: string }
  | { col: string; kind: "range"; min?: number | null; max?: number | null }
  | { col: string; kind: "dates"; from?: string | null; to?: string | null; preset?: string }
  | { col: string; kind: "in"; values: string[] }
  | { col: string; kind: "bool"; value: boolean };

export type SortState = { col: string; dir: "asc" | "desc" } | null;

export type TableState = {
  visible: Record<string, boolean>;
  order: string[];
  widths: Record<string, number>;
  pinFirst: boolean;
  sort: SortState;
  filters: Filter[];
  search: string;
  density: "comfortable" | "compact";
  pageSize: number;
  preset: string;
};

export const DATE_PRESETS: { id: string; label: string; range: () => { from: string | null; to: string | null } }[] = [
  { id: "today", label: "Aujourd'hui", range: () => ({ from: todayISO(), to: todayISO() }) },
  { id: "7d", label: "7 derniers jours", range: () => ({ from: addDays(todayISO(), -6), to: todayISO() }) },
  { id: "30d", label: "30 derniers jours", range: () => ({ from: addDays(todayISO(), -29), to: todayISO() }) },
  {
    id: "month",
    label: "Ce mois",
    range: () => ({ from: todayISO().slice(0, 8) + "01", to: null }),
  },
  {
    id: "lastmonth",
    label: "Mois dernier",
    range: () => {
      const d = new Date();
      const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const last = new Date(d.getFullYear(), d.getMonth(), 0);
      const f = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
      return { from: f(first), to: f(last) };
    },
  },
  { id: "year", label: "Cette année", range: () => ({ from: `${new Date().getFullYear()}-01-01`, to: null }) },
  { id: "past", label: "Dépassée", range: () => ({ from: null, to: addDays(todayISO(), -1) }) },
  { id: "next7", label: "7 prochains jours", range: () => ({ from: todayISO(), to: addDays(todayISO(), 7) }) },
];

export function resolveDates(f: Extract<Filter, { kind: "dates" }>) {
  if (f.preset) {
    const p = DATE_PRESETS.find((x) => x.id === f.preset);
    if (p) return p.range();
  }
  return { from: f.from ?? null, to: f.to ?? null };
}

export function matchFilter<T>(row: T, f: Filter, col: Column<T> | undefined) {
  if (!col) return true;
  const v = col.value(row);
  switch (f.kind) {
    case "text":
      return normalize(String(v ?? "")).includes(normalize(f.q));
    case "range": {
      const n = Number(v ?? 0);
      if (f.min != null && n < f.min) return false;
      if (f.max != null && n > f.max) return false;
      return true;
    }
    case "dates": {
      const { from, to } = resolveDates(f);
      const d = v ? String(v).slice(0, 10) : "";
      if (!d) return !from && !to;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }
    case "in": {
      if (!f.values.length) return true;
      if (Array.isArray(v)) return v.some((x) => f.values.includes(String(x)));
      return f.values.includes(String(v ?? ""));
    }
    case "bool":
      return !!v === f.value;
  }
}

export function compare(a: unknown, b: unknown, type: ColType) {
  const an = a == null || a === "";
  const bn = b == null || b === "";
  if (an && bn) return 0;
  if (an) return 1;
  if (bn) return -1;
  if (type === "number" || type === "money") return Number(a) - Number(b);
  if (type === "boolean") return Number(!!a) - Number(!!b);
  if (Array.isArray(a) || Array.isArray(b)) return String(a).localeCompare(String(b), "fr");
  return String(a).localeCompare(String(b), "fr", { numeric: true, sensitivity: "base" });
}

export function filterLabel<T>(f: Filter, col: Column<T> | undefined) {
  if (!col) return "";
  const fmtN = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
  switch (f.kind) {
    case "text":
      return `contient « ${f.q} »`;
    case "range":
      if (f.min != null && f.max != null) return `${fmtN(f.min)} à ${fmtN(f.max)}`;
      if (f.min != null) return `≥ ${fmtN(f.min)}`;
      if (f.max != null) return `≤ ${fmtN(f.max)}`;
      return "tous";
    case "dates": {
      if (f.preset) return DATE_PRESETS.find((p) => p.id === f.preset)?.label.toLowerCase() ?? "";
      const d = (s: string) => s.split("-").reverse().join("/");
      if (f.from && f.to) return `du ${d(f.from)} au ${d(f.to)}`;
      if (f.from) return `depuis le ${d(f.from)}`;
      if (f.to) return `jusqu'au ${d(f.to)}`;
      return "toutes";
    }
    case "in": {
      const labels = f.values.map((v) => col.options?.find((o) => o.value === v)?.label ?? v);
      return labels.length > 2 ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}` : labels.join(", ");
    }
    case "bool":
      return f.value ? "oui" : "non";
  }
}

export function defaultFilterFor<T>(col: Column<T>): Filter {
  switch (col.type) {
    case "number":
    case "money":
      return { col: col.id, kind: "range", min: null, max: null };
    case "date":
      return { col: col.id, kind: "dates", preset: "month" };
    case "enum":
    case "tags":
      return { col: col.id, kind: "in", values: [] };
    case "boolean":
      return { col: col.id, kind: "bool", value: true };
    default:
      return { col: col.id, kind: "text", q: "" };
  }
}

export function isFilterActive(f: Filter) {
  switch (f.kind) {
    case "text":
      return f.q.trim() !== "";
    case "range":
      return f.min != null || f.max != null;
    case "dates":
      return !!(f.preset || f.from || f.to);
    case "in":
      return f.values.length > 0;
    case "bool":
      return true;
  }
}

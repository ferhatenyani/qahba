"use client";

import * as React from "react";
import { HoverCard } from "radix-ui";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  ListChecks,
  MoreHorizontal,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge, Button, Checkbox, Empty, Segmented, cn } from "@/components/ui/core";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { report, toast } from "@/components/ui/toast";
import { useApp } from "@/components/app/provider";
import { exportExcel, exportTablePdf, slug } from "@/lib/export";
import { date as fmtDate, money, normalize } from "@/lib/format";
import { restore, softDelete, type CustomEntity, type Entity } from "@/server/actions";
import { compare, matchFilter, type Column, type Filter, type TableState } from "./types";
import { FilterBar, FilterChips } from "./filters";
import { ColumnsMenu, ViewsMenu } from "./columns-menu";
import { customColumns } from "./custom-cell";
import { ImportDialog, type ImportConfig } from "./import-dialog";

export type Preset<T> = { id: string; label: string; test: (r: T) => boolean };

type Props<T extends { id: number }> = {
  tableId: string;
  title: string;
  rows: T[];
  columns: Column<T>[];
  presets?: Preset<T>[];
  defaultSort?: TableState["sort"];
  onOpen?: (r: T) => void;
  bulk?: (selected: T[], clear: () => void) => React.ReactNode;
  entity?: Entity;
  customEntity?: CustomEntity;
  importer?: ImportConfig;
  preview?: (r: T) => React.ReactNode;
  empty?: React.ReactNode;
  rowClassName?: (r: T) => string | undefined;
  searchPlaceholder?: string;
};

const CHECK_W = 44;

function defaultState<T>(cols: Column<T>[], defaultSort: TableState["sort"]): TableState {
  return {
    visible: Object.fromEntries(cols.map((c) => [c.id, !c.hidden])),
    order: cols.map((c) => c.id),
    widths: {},
    pinFirst: true,
    sort: defaultSort ?? null,
    filters: [],
    search: "",
    density: "comfortable",
    pageSize: 50,
    preset: "all",
  };
}

function exportCell<T>(c: Column<T>, r: T): string | number | null {
  if (c.exportValue) return c.exportValue(r);
  const v = c.value(r);
  if (v == null || v === "") return null;
  switch (c.type) {
    case "money":
    case "number":
      return Number(v);
    case "date":
      return fmtDate(String(v), "num");
    case "enum":
      return c.options?.find((o) => o.value === v)?.label ?? String(v);
    case "tags":
      return Array.isArray(v) ? v.join(", ") : String(v);
    case "boolean":
      return v ? "Oui" : "Non";
    default:
      return String(v);
  }
}

export function DataTable<T extends { id: number; custom?: Record<string, unknown> }>(props: Props<T>) {
  const { tableId, rows, presets, onOpen, entity, customEntity, importer, preview } = props;
  const { lookups, mutated } = useApp();

  const columns = React.useMemo<Column<T>[]>(() => {
    if (!customEntity) return props.columns;
    return [...props.columns, ...customColumns(lookups.fields, customEntity)] as Column<T>[];
  }, [props.columns, customEntity, lookups.fields]);

  const storageKey = `qehba:table:${tableId}`;
  const [state, setStateRaw] = React.useState<TableState>(() => defaultState(columns, props.defaultSort ?? null));
  const [ready, setReady] = React.useState(false);

  // Load saved layout after mount (browser storage is per device).
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<TableState>;
        setStateRaw((s) => ({ ...s, ...saved, search: "" }));
      }
    } catch {}
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep column order in sync when columns are added/removed.
  React.useEffect(() => {
    setStateRaw((s) => {
      const ids = columns.map((c) => c.id);
      const order = [...s.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !s.order.includes(id))];
      const visible = { ...s.visible };
      for (const c of columns) if (visible[c.id] === undefined) visible[c.id] = !c.hidden;
      if (order.join() === s.order.join() && Object.keys(visible).length === Object.keys(s.visible).length) return s;
      return { ...s, order, visible };
    });
  }, [columns]);

  React.useEffect(() => {
    if (!ready) return;
    try {
      const { search: _s, ...persist } = state;
      void _s;
      localStorage.setItem(storageKey, JSON.stringify(persist));
    } catch {}
  }, [state, ready, storageKey]);

  const setState = React.useCallback((fn: (s: TableState) => TableState) => setStateRaw(fn), []);
  const [page, setPage] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);

  const colById = React.useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const visibleCols = React.useMemo(
    () => state.order.map((id) => colById.get(id)).filter((c): c is Column<T> => !!c && state.visible[c.id] !== false),
    [state.order, state.visible, colById],
  );

  // Pipeline: preset → search → filters → sort
  const presetCounts = React.useMemo(() => {
    if (!presets) return {};
    return Object.fromEntries(presets.map((p) => [p.id, rows.filter(p.test).length]));
  }, [presets, rows]);

  const filtered = React.useMemo(() => {
    let out = rows;
    const preset = presets?.find((p) => p.id === state.preset);
    if (preset) out = out.filter(preset.test);
    const q = normalize(state.search);
    if (q) {
      const searchable = columns.filter((c) => c.type === "text" || c.type === "enum" || c.type === "tags" || c.mobile === "title");
      out = out.filter((r) =>
        searchable.some((c) => {
          const v = c.value(r);
          const s = Array.isArray(v) ? v.join(" ") : c.type === "enum" ? (c.options?.find((o) => o.value === v)?.label ?? v) : v;
          return normalize(String(s ?? "")).includes(q);
        }),
      );
    }
    for (const f of state.filters) out = out.filter((r) => matchFilter(r, f, colById.get(f.col)));
    if (state.sort) {
      const c = colById.get(state.sort.col);
      if (c) {
        const dir = state.sort.dir === "asc" ? 1 : -1;
        out = [...out].sort((a, b) => compare(c.value(a), c.value(b), c.type) * dir);
      }
    }
    return out;
  }, [rows, presets, state.preset, state.search, state.filters, state.sort, columns, colById]);

  React.useEffect(() => setPage(0), [state.preset, state.search, state.filters, state.sort, state.pageSize]);
  React.useEffect(() => {
    setSelected((sel) => {
      if (!sel.size) return sel;
      const ids = new Set(rows.map((r) => r.id));
      const next = new Set([...sel].filter((id) => ids.has(id)));
      return next.size === sel.size ? sel : next;
    });
  }, [rows]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / state.pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * state.pageSize, (safePage + 1) * state.pageSize);
  const selectedRows = React.useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);
  const allFilteredSelected = filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  const someSelected = selected.size > 0;

  const toggleAll = () => setSelected(allFilteredSelected ? new Set() : new Set(filtered.map((r) => r.id)));
  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const clear = () => {
    setSelected(new Set());
    setSelectMode(false);
  };

  const sortBy = (c: Column<T>) => {
    if (c.sortable === false) return;
    setState((s) => {
      if (s.sort?.col !== c.id) return { ...s, sort: { col: c.id, dir: c.type === "text" ? "asc" : "desc" } };
      if (s.sort.dir === (c.type === "text" ? "asc" : "desc")) return { ...s, sort: { col: c.id, dir: c.type === "text" ? "desc" : "asc" } };
      return { ...s, sort: null };
    });
  };

  /* ----- export ----- */
  const doExport = async (kind: "xlsx" | "pdf") => {
    const data = someSelected ? filtered.filter((r) => selected.has(r.id)) : filtered;
    const cols = visibleCols;
    const headers = cols.map((c) => c.header);
    const body = data.map((r) => cols.map((c) => exportCell(c, r)));
    try {
      if (kind === "xlsx") {
        await exportExcel(slug(props.title), [
          {
            name: props.title,
            headers,
            rows: body,
            numFmt: Object.fromEntries(cols.map((c, i) => [i, c.type === "money" ? '#,##0.00 "DA"' : ""]).filter(([, f]) => f)),
          },
        ]);
      } else {
        const fmtd = data.map((r) =>
          cols.map((c) => {
            const v = exportCell(c, r);
            return c.type === "money" && typeof v === "number" ? money(v) : v;
          }),
        );
        const totals = cols.some((c) => c.total)
          ? cols.map((c, i) => (c.total ? money(data.reduce((n, r) => n + Number(c.value(r) ?? 0), 0)) : i === 0 ? "Total" : null))
          : undefined;
        await exportTablePdf({
          title: props.title,
          subtitle: someSelected ? "Sélection" : state.filters.length || state.preset !== "all" ? "Liste filtrée" : undefined,
          company: lookups.settings.company,
          headers,
          rows: fmtd,
          align: cols.map((c) => (c.type === "money" || c.type === "number" ? "right" : "left")),
          nowrap: cols.map((c) => c.type === "money" || c.type === "number" || c.type === "date" || /phone|reference|number/i.test(c.id)),
          totals,
        });
      }
      toast(kind === "xlsx" ? `Fichier Excel téléchargé (${data.length} lignes)` : `PDF téléchargé (${data.length} lignes)`);
    } catch {
      toast("L'export a échoué. Réessayez.", { tone: "error" });
    }
  };

  const doDelete = async (ids: number[]) => {
    if (!entity) return;
    const res = await softDelete(entity, ids);
    if (res.ok) {
      clear();
      mutated();
      const at = res.data!.at;
      toast(res.message ?? "Supprimé", {
        action: {
          label: "Annuler",
          onClick: async () => {
            report(await restore(entity, ids, at));
            mutated();
          },
        },
      });
    } else report(res);
  };

  /* ----- column resize (DOM during drag, commit at end) ----- */
  const colRefs = React.useRef<Map<string, HTMLTableColElement>>(new Map());
  const startResize = (e: React.PointerEvent, c: Column<T>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = colRefs.current.get(c.id);
    if (!el) return;
    const startX = e.clientX;
    const startW = el.getBoundingClientRect().width || state.widths[c.id] || c.width || 140;
    let w = startW;
    const move = (ev: PointerEvent) => {
      w = Math.max(70, Math.min(600, startW + ev.clientX - startX));
      el.style.width = `${w}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setState((s) => ({ ...s, widths: { ...s.widths, [c.id]: Math.round(w) } }));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const widthOf = (c: Column<T>) => state.widths[c.id] ?? c.width ?? (c.type === "money" ? 130 : c.type === "date" ? 120 : 160);
  const rowH = state.density === "compact" ? "h-[34px]" : "h-[44px]";
  const totalCols = visibleCols.filter((c) => c.total);

  const titleCol = columns.find((c) => c.mobile === "title") ?? visibleCols[0];
  const subtitleCols = columns.filter((c) => c.mobile === "subtitle");
  const amountCol = columns.find((c) => c.mobile === "amount");
  const badgeCols = columns.filter((c) => c.mobile === "badge");

  const applyView = (v: Partial<TableState>) => {
    setState((s) => ({ ...s, ...v, search: s.search }));
    toast("Vue appliquée");
  };

  const hasActive = state.filters.length > 0 || !!state.search || state.preset !== "all";

  return (
    <div className="flex min-w-0 flex-col">
      {/* Presets */}
      {presets?.length ? (
        <div className="-mx-4 mb-3 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Segmented
            value={state.preset}
            onChange={(v) => setState((s) => ({ ...s, preset: v }))}
            options={[{ value: "all", label: "Tous", count: rows.length }, ...presets.map((p) => ({ value: p.id, label: p.label, count: presetCounts[p.id] }))]}
          />
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-[180px] md:max-w-[340px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            type="search"
            value={state.search}
            onChange={(e) => setState((s) => ({ ...s, search: e.target.value }))}
            placeholder={props.searchPlaceholder ?? "Rechercher…"}
            aria-label="Rechercher dans le tableau"
            className="h-10 w-full rounded-sm border border-rule-strong bg-bg pl-9 pr-8 text-[15px] outline-none transition-colors hover:border-faint focus:border-accent focus:ring-[3px] focus:ring-accent/15 md:h-9 md:text-sm"
          />
          {state.search ? (
            <button type="button" aria-label="Effacer la recherche" onClick={() => setState((s) => ({ ...s, search: "" }))} className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-[5px] text-faint hover:bg-surface hover:text-ink">
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <FilterBar columns={columns} rows={rows} filters={state.filters} onChange={(f: Filter[]) => setState((s) => ({ ...s, filters: f }))} />
        <div className="ml-auto flex items-center gap-2">
          <Button variant={selectMode ? "primary" : "secondary"} size="icon" className="md:hidden" aria-label="Sélectionner" onClick={() => (selectMode ? clear() : setSelectMode(true))}>
            <ListChecks />
          </Button>
          <ViewsMenu tableId={tableId} state={state} apply={applyView} />
          <ColumnsMenu columns={columns} state={state} setState={setState} customEntity={customEntity} onReset={() => setStateRaw(defaultState(columns, props.defaultSort ?? null))} />
          <Menu>
            <MenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="Exporter et importer">
                <MoreHorizontal />
              </Button>
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem icon={<FileSpreadsheet />} onSelect={() => doExport("xlsx")}>
                Exporter en Excel{someSelected ? ` (${selected.size})` : ""}
              </MenuItem>
              <MenuItem icon={<FileText />} onSelect={() => doExport("pdf")}>
                Exporter en PDF{someSelected ? ` (${selected.size})` : ""}
              </MenuItem>
              {importer ? (
                <>
                  <MenuSeparator />
                  <MenuItem icon={<Upload />} onSelect={() => setImportOpen(true)}>
                    Importer depuis Excel
                  </MenuItem>
                </>
              ) : null}
            </MenuContent>
          </Menu>
        </div>
      </div>

      {state.filters.length ? (
        <div className="mt-2.5">
          <FilterChips columns={columns} rows={rows} filters={state.filters} onChange={(f) => setState((s) => ({ ...s, filters: f }))} />
        </div>
      ) : null}

      {/* Desktop table */}
      <div className="mt-3 hidden overflow-hidden rounded-md border border-rule md:block">
        <div className="max-h-[calc(100dvh-260px)] min-h-[200px] overflow-auto">
          <table className="w-max min-w-full table-fixed border-separate border-spacing-0 text-sm">
            <colgroup>
              <col style={{ width: CHECK_W }} />
              {visibleCols.map((c) => (
                <col
                  key={c.id}
                  ref={(el) => {
                    if (el) colRefs.current.set(c.id, el);
                    else colRefs.current.delete(c.id);
                  }}
                  style={{ width: widthOf(c) }}
                />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-[3] h-10 border-b border-rule bg-surface px-3 text-left">
                  <Checkbox
                    aria-label="Tout sélectionner"
                    checked={allFilteredSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={toggleAll}
                  />
                </th>
                {visibleCols.map((c, i) => {
                  const sorted = state.sort?.col === c.id ? state.sort.dir : null;
                  const right = c.type === "money" || c.type === "number";
                  const pinned = state.pinFirst && i === 0;
                  return (
                    <th
                      key={c.id}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      className={cn(
                        "group/th relative top-0 z-[2] h-10 select-none border-b border-rule bg-surface px-3 font-medium text-ink-2 sticky",
                        pinned && "z-[3]",
                        right ? "text-right" : "text-left",
                      )}
                      style={pinned ? { left: CHECK_W } : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => sortBy(c)}
                        className={cn("inline-flex max-w-full items-center gap-1 text-[13px] hover:text-ink", right && "flex-row-reverse", sorted && "text-ink")}
                      >
                        <span className="truncate">{c.header}</span>
                        {sorted === "asc" ? <ArrowUp className="size-3.5 shrink-0 text-accent" /> : sorted === "desc" ? <ArrowDown className="size-3.5 shrink-0 text-accent" /> : null}
                      </button>
                      <span
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Redimensionner ${c.header}`}
                        onPointerDown={(e) => startResize(e, c)}
                        onDoubleClick={() => setState((s) => { const w = { ...s.widths }; delete w[c.id]; return { ...s, widths: w }; })}
                        className="absolute -right-1 top-0 z-[4] h-full w-2 cursor-col-resize after:absolute after:inset-y-2 after:left-[3px] after:w-0.5 after:rounded-full after:bg-transparent hover:after:bg-accent-line group-hover/th:after:bg-rule-strong"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => {
                const isSel = selected.has(r.id);
                return (
                  <tr
                    key={r.id}
                    tabIndex={0}
                    onClick={() => onOpen?.(r)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onOpen?.(r);
                      if (e.key === " ") {
                        e.preventDefault();
                        toggle(r.id);
                      }
                    }}
                    className={cn("group/row cursor-pointer outline-none focus-visible:[&>td]:bg-accent-soft", props.rowClassName?.(r))}
                  >
                    <td className={cn("sticky left-0 z-[1] border-b border-rule px-3", rowH, isSel ? "bg-accent-soft" : "bg-bg group-hover/row:bg-surface")}>
                      <Checkbox checked={isSel} onCheckedChange={() => toggle(r.id)} aria-label="Sélectionner la ligne" />
                    </td>
                    {visibleCols.map((c, i) => {
                      const right = c.type === "money" || c.type === "number";
                      const pinned = state.pinFirst && i === 0;
                      const content = c.cell ? c.cell(r) : <DefaultCell col={c} row={r} />;
                      return (
                        <td
                          key={c.id}
                          className={cn(
                            "truncate border-b border-rule px-3",
                            rowH,
                            right && "tnum text-right",
                            isSel ? "bg-accent-soft" : "bg-bg group-hover/row:bg-surface",
                            pinned && "sticky z-[1] font-medium shadow-[inset_-1px_0_0_var(--rule)]",
                          )}
                          style={pinned ? { left: CHECK_W } : undefined}
                        >
                          {i === 0 && preview ? <PreviewCard content={preview(r)}>{content}</PreviewCard> : content}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            {totalCols.length && filtered.length ? (
              <tfoot>
                <tr>
                  <td className="sticky bottom-0 left-0 z-[2] h-10 border-t border-rule-strong bg-bg" />
                  {visibleCols.map((c, i) => (
                    <td
                      key={c.id}
                      className={cn("tnum sticky bottom-0 z-[1] h-10 truncate border-t border-rule-strong bg-bg px-3 font-semibold", (c.type === "money" || c.type === "number") && "text-right", state.pinFirst && i === 0 && "z-[2]")}
                      style={state.pinFirst && i === 0 ? { left: CHECK_W } : undefined}
                    >
                      {c.total
                        ? c.type === "money"
                          ? money(filtered.reduce((n, r) => n + Number(c.value(r) ?? 0), 0))
                          : new Intl.NumberFormat("fr-FR").format(filtered.reduce((n, r) => n + Number(c.value(r) ?? 0), 0))
                        : i === 0
                          ? <span className="text-muted">Total ({filtered.length})</span>
                          : null}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
          {filtered.length === 0 ? (
            hasActive ? (
              <Empty
                title="Aucun résultat"
                text="Aucune ligne ne correspond à la recherche ou aux filtres."
                action={
                  <Button onClick={() => setState((s) => ({ ...s, filters: [], search: "", preset: "all" }))}>Effacer les filtres</Button>
                }
              />
            ) : (
              props.empty
            )
          ) : null}
        </div>
      </div>

      {/* Mobile list */}
      <div className="mt-3 md:hidden">
        {selectMode ? (
          <div className="mb-2 flex items-center justify-between rounded-sm bg-surface px-3 py-2">
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox checked={allFilteredSelected ? true : someSelected ? "indeterminate" : false} onCheckedChange={toggleAll} aria-label="Tout sélectionner" />
              Tout sélectionner ({filtered.length})
            </label>
            <button type="button" onClick={clear} className="text-sm font-medium text-accent">
              Terminer
            </button>
          </div>
        ) : null}
        <ul className="divide-y divide-rule border-y border-rule">
          {pageRows.map((r) => {
            const isSel = selected.has(r.id);
            return (
              <li key={r.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => (selectMode ? toggle(r.id) : onOpen?.(r))}
                  className={cn("flex items-start gap-3 px-1 py-3 active:bg-surface", isSel && "bg-accent-soft", props.rowClassName?.(r))}
                >
                  {selectMode ? (
                    <div className="pt-0.5">
                      <Checkbox checked={isSel} onCheckedChange={() => toggle(r.id)} aria-label="Sélectionner" />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-ink">
                      {titleCol ? (titleCol.cell ? titleCol.cell(r) : String(titleCol.value(r) ?? "")) : null}
                    </div>
                    {subtitleCols.length ? (
                      <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
                        {subtitleCols.map((c) => {
                          const v = c.value(r);
                          if (v == null || v === "" || (Array.isArray(v) && !v.length)) return null;
                          return <span key={c.id} className="truncate">{c.type === "date" ? fmtDate(String(v)) : c.cell ? c.cell(r) : String(v)}</span>;
                        })}
                      </div>
                    ) : null}
                    {badgeCols.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {badgeCols.map((c) => (
                          <React.Fragment key={c.id}>{c.cell ? c.cell(r) : <DefaultCell col={c} row={r} />}</React.Fragment>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {amountCol ? <div className="shrink-0 pt-0.5 text-right text-[15px]">{amountCol.cell ? amountCol.cell(r) : money(Number(amountCol.value(r) ?? 0))}</div> : null}
                </div>
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 ? (
          hasActive ? (
            <Empty title="Aucun résultat" text="Aucune ligne ne correspond à la recherche ou aux filtres." action={<Button onClick={() => setState((s) => ({ ...s, filters: [], search: "", preset: "all" }))}>Effacer les filtres</Button>} />
          ) : (
            props.empty
          )
        ) : null}
      </div>

      {/* Pagination */}
      {filtered.length > 0 ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-[13px] text-muted">
          <span className="tnum">
            {filtered.length > state.pageSize
              ? `${safePage * state.pageSize + 1}–${Math.min(filtered.length, (safePage + 1) * state.pageSize)} sur ${filtered.length}`
              : `${filtered.length} ligne${filtered.length > 1 ? "s" : ""}`}
            {filtered.length !== rows.length ? ` (${rows.length} au total)` : ""}
          </span>
          <div className="flex items-center gap-1">
            <Menu>
              <MenuTrigger asChild>
                <button type="button" className="tnum hidden h-8 rounded-[6px] px-2 hover:bg-surface hover:text-ink sm:block">
                  {state.pageSize} par page
                </button>
              </MenuTrigger>
              <MenuContent align="end" className="min-w-[140px]">
                {[25, 50, 100, 250].map((n) => (
                  <MenuItem key={n} onSelect={() => setState((s) => ({ ...s, pageSize: n }))}>
                    {n} par page
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
            {pageCount > 1 ? (
              <>
                <Button size="icon-sm" variant="ghost" aria-label="Page précédente" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                  <ChevronLeft />
                </Button>
                <span className="tnum px-1">
                  {safePage + 1} / {pageCount}
                </span>
                <Button size="icon-sm" variant="ghost" aria-label="Page suivante" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                  <ChevronRight />
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Bulk bar */}
      {someSelected ? (
        <div
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-24px)] items-center gap-1 overflow-x-auto rounded-lg bg-ink py-1.5 pl-4 pr-1.5 text-white shadow-elev md:bottom-6"
          style={{ animation: "bar-in 200ms var(--ease-out)", transform: "translate3d(-50%,0,0)" }}
        >
          <span className="tnum mr-2 whitespace-nowrap text-sm font-medium">
            {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-1 [&_button]:text-white [&_button:hover]:bg-white/10">
            {props.bulk?.(selectedRows, clear)}
            <BulkButton icon={<Download />} label="Excel" onClick={() => doExport("xlsx")} />
            <BulkButton icon={<FileText />} label="PDF" onClick={() => doExport("pdf")} />
            {entity ? <BulkButton icon={<Trash2 />} label="Supprimer" onClick={() => doDelete([...selected])} /> : null}
          </div>
          <button type="button" aria-label="Désélectionner" onClick={clear} className="ml-1 flex size-8 shrink-0 items-center justify-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {importer ? <ImportDialog open={importOpen} onOpenChange={setImportOpen} config={importer} /> : null}
    </div>
  );
}

export function BulkButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] px-2.5 text-[13px] font-medium [&_svg]:size-4">
      {icon}
      <span>{label}</span>
    </button>
  );
}

function DefaultCell<T>({ col, row }: { col: Column<T>; row: T }) {
  const v = col.value(row);
  if (v == null || v === "") return <span className="text-faint">—</span>;
  switch (col.type) {
    case "money":
      return <>{money(Number(v))}</>;
    case "number":
      return <>{new Intl.NumberFormat("fr-FR").format(Number(v))}</>;
    case "date":
      return <span className="tnum">{fmtDate(String(v))}</span>;
    case "enum": {
      const o = col.options?.find((x) => x.value === v);
      return o?.tone ? <Badge tone={o.tone}>{o.label}</Badge> : <>{o?.label ?? String(v)}</>;
    }
    case "tags":
      return (
        <span className="flex gap-1 overflow-hidden">
          {(v as string[]).map((t) => (
            <span key={t} className="inline-flex h-[22px] shrink-0 items-center rounded-[5px] border border-rule px-1.5 text-[12px] text-ink-2">
              {t}
            </span>
          ))}
        </span>
      );
    case "boolean":
      return <>{v ? "Oui" : "Non"}</>;
    default:
      return <>{String(v)}</>;
  }
}

function PreviewCard({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <HoverCard.Root openDelay={550} closeDelay={80}>
      <HoverCard.Trigger asChild>
        <span className="block truncate">{children}</span>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content side="right" align="start" sideOffset={12} collisionPadding={12} className="float-in z-[65] w-[300px] rounded-md bg-bg p-4 shadow-elev" onClick={(e) => e.stopPropagation()}>
          {content}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

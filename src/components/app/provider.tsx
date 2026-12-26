"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { buildLedger, type Ledger } from "@/lib/ledger";
import type { AppData, Company } from "@/server/data";

/* ------------------------------------------------------------------
   Data: the layout loads everything once; pages read it from here, so
   moving between pages needs no extra request. Every save re-renders
   the layout with fresh data.
   ------------------------------------------------------------------ */

type DataCtx = { L: Ledger; company: Company };
const DataContext = React.createContext<DataCtx | null>(null);

/** Shell (nav badges) lives outside the data boundary: it gets a copy through this store, browser only. */
let shared: Ledger | null = null;
const sharedListeners = new Set<() => void>();

export function DataProvider({ data, children }: { data: AppData; children: React.ReactNode }) {
  const L = React.useMemo(() => buildLedger(data.raw, data.today), [data]);
  const value = React.useMemo(() => ({ L, company: data.company }), [L, data.company]);
  React.useEffect(() => {
    shared = L;
    sharedListeners.forEach((l) => l());
  }, [L]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const c = React.useContext(DataContext);
  if (!c) throw new Error("useData outside DataProvider");
  return c;
}

export function useSharedLedger() {
  return React.useSyncExternalStore(
    (cb) => {
      sharedListeners.add(cb);
      return () => sharedListeners.delete(cb);
    },
    () => shared,
    () => null,
  );
}

/* ------------------------------------------------------------------
   Sheets: the stack lives in the URL (?d=order:5|payment-form:new~order=5)
   so the phone's back button closes the top sheet. history.pushState keeps
   it client-side (no server request).
   ------------------------------------------------------------------ */

export type SheetSpec = { kind: string; id: string; params: Record<string, string> };

export function parseSpec(s: string): SheetSpec {
  const [head, ...rest] = s.split("~");
  const [kind, id = "new"] = head.split(":");
  const params: Record<string, string> = {};
  for (const r of rest) {
    const [k, v = ""] = r.split("=");
    params[k] = decodeURIComponent(v);
  }
  return { kind, id, params };
}

export function spec(kind: string, id: string | number = "new", params: Record<string, string | number | null | undefined> = {}) {
  const extra = Object.entries(params)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `~${k}=${encodeURIComponent(String(v))}`)
    .join("");
  return `${kind}:${id}${extra}`;
}

type SheetCtx = {
  stack: string[];
  closing: number | null;
  open: (s: string) => void;
  replaceTop: (s: string) => void;
  close: () => void;
  closeAll: () => void;
};

const SheetContext = React.createContext<SheetCtx | null>(null);

export function useSheets() {
  const c = React.useContext(SheetContext);
  if (!c) throw new Error("useSheets outside SheetProvider");
  return c;
}

const CLOSE_MS = 180;

function currentStack() {
  return new URLSearchParams(window.location.search).get("d")?.split("|").filter(Boolean) ?? [];
}

/**
 * The stack is React state, mirrored to the URL. The URL is only read on load,
 * on route change and on back/forward, so a router refresh after a save
 * (which rewrites the URL itself) cannot undo a sheet change.
 */
export function SheetProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [stack, setStack] = React.useState<string[]>([]);
  const [closing, setClosing] = React.useState<number | null>(null);
  const ref = React.useRef(stack);
  ref.current = stack;

  React.useEffect(() => setStack(currentStack()), [pathname]);
  React.useEffect(() => {
    const onPop = () => setStack(currentStack());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const write = React.useCallback((next: string[], mode: "push" | "replace") => {
    ref.current = next;
    setStack(next);
    const params = new URLSearchParams(window.location.search);
    if (next.length) params.set("d", next.join("|"));
    else params.delete("d");
    const qs = params.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    // Pushed entries are marked so closing can go back instead of leaving a dead entry.
    if (mode === "push") window.history.pushState({ ...(window.history.state ?? {}), qehbaSheet: next.length }, "", url);
    else window.history.replaceState(window.history.state, "", url);
  }, []);

  const open = React.useCallback(
    (s: string) => {
      const cur = ref.current;
      if (cur.at(-1) === s) return;
      write([...cur.slice(-3), s], "push");
    },
    [write],
  );

  const replaceTop = React.useCallback((s: string) => write([...ref.current.slice(0, -1), s], "replace"), [write]);

  const close = React.useCallback(() => {
    const cur = ref.current;
    if (!cur.length) return;
    setClosing(cur.length - 1);
    window.setTimeout(() => {
      setClosing(null);
      const next = ref.current.slice(0, -1);
      const st = window.history.state as { qehbaSheet?: number } | null;
      if (st?.qehbaSheet === ref.current.length) {
        ref.current = next;
        setStack(next);
        window.history.back();
      } else write(next, "replace");
    }, CLOSE_MS);
  }, [write]);

  const closeAll = React.useCallback(() => write([], "replace"), [write]);

  const value = React.useMemo(() => ({ stack, closing, open, replaceTop, close, closeAll }), [stack, closing, open, replaceTop, close, closeAll]);
  return <SheetContext.Provider value={value}>{children}</SheetContext.Provider>;
}

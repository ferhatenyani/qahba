"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type { Lookups } from "@/server/actions";

/**
 * Drawer stack lives in the URL (?d=client:12|order:5) so the phone's back button
 * closes the top drawer and any drawer can be linked to. We use history.pushState
 * so opening a drawer never re-renders the page on the server.
 */

export type DrawerSpec = { kind: string; id: string; params: Record<string, string> };

export function parseSpec(s: string): DrawerSpec {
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

type Ctx = {
  lookups: Lookups;
  stack: string[];
  closing: number | null;
  open: (s: string) => void;
  replaceTop: (s: string) => void;
  close: () => void;
  closeAll: () => void;
  version: number;
  mutated: () => void;
};

const AppCtx = React.createContext<Ctx | null>(null);

export function useApp() {
  const c = React.useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

const CLOSE_MS = 170;

export function AppProvider({ lookups, children }: { lookups: Lookups; children: React.ReactNode }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const stack = React.useMemo(() => (sp.get("d") ? sp.get("d")!.split("|").filter(Boolean) : []), [sp]);
  const [closing, setClosing] = React.useState<number | null>(null);
  const [version, setVersion] = React.useState(0);

  const write = React.useCallback(
    (next: string[], mode: "push" | "replace") => {
      const params = new URLSearchParams(window.location.search);
      if (next.length) params.set("d", next.join("|"));
      else params.delete("d");
      const qs = params.toString();
      const url = `${pathname}${qs ? `?${qs}` : ""}`;
      if (mode === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [pathname],
  );

  const open = React.useCallback(
    (s: string) => {
      const cur = new URLSearchParams(window.location.search).get("d")?.split("|").filter(Boolean) ?? [];
      if (cur.at(-1) === s) return;
      write([...cur.slice(-2), s], "push");
    },
    [write],
  );

  const replaceTop = React.useCallback(
    (s: string) => {
      const cur = new URLSearchParams(window.location.search).get("d")?.split("|").filter(Boolean) ?? [];
      write([...cur.slice(0, -1), s], "replace");
    },
    [write],
  );

  const close = React.useCallback(() => {
    const cur = new URLSearchParams(window.location.search).get("d")?.split("|").filter(Boolean) ?? [];
    if (!cur.length) return;
    setClosing(cur.length - 1);
    window.setTimeout(() => {
      setClosing(null);
      write(cur.slice(0, -1), "replace");
    }, CLOSE_MS);
  }, [write]);

  const closeAll = React.useCallback(() => write([], "replace"), [write]);

  // Server actions call revalidatePath, which already refreshes page data;
  // this only tells open drawers to refetch their details.
  const mutated = React.useCallback(() => setVersion((v) => v + 1), []);
  void router;

  const value = React.useMemo(
    () => ({ lookups, stack, closing, open, replaceTop, close, closeAll, version, mutated }),
    [lookups, stack, closing, open, replaceTop, close, closeAll, version, mutated],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

/** Fetch drawer details and refetch after any mutation. */
export function useDetail<T>(fetcher: () => Promise<T>, deps: React.DependencyList) {
  const { version } = useApp();
  const [data, setData] = React.useState<T | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    fetcher().then((d) => {
      if (alive) {
        setData(d);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);
  return { data, loading };
}

"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "./core";

type ToastItem = {
  id: number;
  message: string;
  tone: "default" | "error";
  action?: { label: string; onClick: () => void };
  duration: number;
};

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(
  message: string,
  opts: { tone?: "default" | "error"; action?: { label: string; onClick: () => void }; duration?: number } = {},
) {
  const id = ++seq;
  items = [...items.slice(-2), { id, message, tone: opts.tone ?? "default", action: opts.action, duration: opts.duration ?? (opts.action ? 6000 : 3200) }];
  emit();
  return id;
}

export function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export function Toaster() {
  const list = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => items,
    () => items,
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[90] flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end"
    >
      {list.map((t) => (
        <ToastView key={t.id} t={t} />
      ))}
    </div>
  );
}

function ToastView({ t }: { t: ToastItem }) {
  React.useEffect(() => {
    const h = setTimeout(() => dismiss(t.id), t.duration);
    return () => clearTimeout(h);
  }, [t.id, t.duration]);
  return (
    <div
      role="status"
      style={{ animation: "toast-in 180ms var(--ease-out)" }}
      className={cn(
        "pointer-events-auto flex min-h-11 w-full max-w-[420px] items-center gap-3 rounded-md py-2 pl-4 pr-2 text-sm shadow-elev md:w-auto md:min-w-[320px]",
        t.tone === "error" ? "bg-debt text-white" : "bg-ink text-white",
      )}
    >
      <span className="flex-1 leading-snug">{t.message}</span>
      {t.action ? (
        <button
          type="button"
          onClick={() => {
            t.action!.onClick();
            dismiss(t.id);
          }}
          className="h-8 rounded-[6px] px-2.5 text-[13px] font-semibold text-white underline-offset-2 hover:bg-white/10"
        >
          {t.action.label}
        </button>
      ) : null}
      <button type="button" aria-label="Fermer" onClick={() => dismiss(t.id)} className="flex size-8 items-center justify-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white">
        <X className="size-4" />
      </button>
    </div>
  );
}

/** Show a server action's result as a toast. Returns true on success. */
export function report(res: { ok: boolean; message?: string; error?: string } | undefined, action?: { label: string; onClick: () => void }) {
  if (!res) return false;
  if (res.ok) {
    if (res.message) toast(res.message, { action });
    return true;
  }
  toast(res.error ?? "Une erreur est survenue.", { tone: "error" });
  return false;
}

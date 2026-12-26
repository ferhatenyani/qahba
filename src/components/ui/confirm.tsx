"use client";

import * as React from "react";
import { Button } from "./core";
import { Dialog } from "./overlay";

type Ask = { title: string; text?: React.ReactNode; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void };

let current: Ask | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** await confirmAction({ title: "Supprimer ?" }) → true when confirmed. */
export function confirmAction(opts: Omit<Ask, "resolve">) {
  return new Promise<boolean>((resolve) => {
    current?.resolve(false);
    current = { ...opts, resolve };
    emit();
  });
}

export function ConfirmHost() {
  const ask = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
  const [open, setOpen] = React.useState(false);
  const shown = React.useRef<Ask | null>(null);
  if (ask) shown.current = ask;
  React.useEffect(() => setOpen(!!ask), [ask]);

  const answer = (v: boolean) => {
    current?.resolve(v);
    current = null;
    setOpen(false);
    emit();
  };
  const a = shown.current;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) answer(false);
      }}
      title={a?.title ?? ""}
      description={a?.text}
      size="sm"
      footer={
        <>
          <Button onClick={() => answer(false)} className="flex-1 md:flex-none">
            Annuler
          </Button>
          <Button variant={a?.danger ? "debt" : "primary"} onClick={() => answer(true)} className="flex-1 md:flex-none">
            {a?.confirmLabel ?? "Confirmer"}
          </Button>
        </>
      }
    />
  );
}

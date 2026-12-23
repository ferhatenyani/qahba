"use client";

import * as React from "react";
import { Delete, Lock } from "lucide-react";
import { cn } from "@/components/ui/core";
import { logout, verifyPin } from "@/server/auth-actions";

const KEY = "qehba:locked";
const LAST = "qehba:last-active";

function read(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function write(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
}

/** Locks the screen after inactivity; unlock with the PIN set in Paramètres. */
export function AutoLock({ minutes, enabled }: { minutes: number; enabled: boolean }) {
  const [locked, setLocked] = React.useState(false);
  const active = enabled && minutes > 0;

  React.useEffect(() => {
    if (!active) {
      write(KEY, null);
      setLocked(false);
      return;
    }
    const limit = minutes * 60_000;
    const last = Number(read(LAST) ?? Date.now());
    if (read(KEY) === "1" || Date.now() - last > limit) {
      write(KEY, "1");
      setLocked(true);
    }
    let lastWrite = 0;
    const bump = () => {
      const now = Date.now();
      if (now - lastWrite > 5000) {
        write(LAST, String(now));
        lastWrite = now;
      }
    };
    const check = () => {
      const l = Number(read(LAST) ?? Date.now());
      if (Date.now() - l > limit) {
        write(KEY, "1");
        setLocked(true);
      }
    };
    bump();
    const evs = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = window.setInterval(check, 15_000);
    const vis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", vis);
    const storage = (e: StorageEvent) => e.key === KEY && setLocked(e.newValue === "1");
    window.addEventListener("storage", storage);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("storage", storage);
    };
  }, [active, minutes]);

  if (!locked) return null;
  return (
    <LockScreen
      onUnlock={() => {
        write(KEY, null);
        write(LAST, String(Date.now()));
        setLocked(false);
      }}
    />
  );
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = React.useState("");
  const [error, setError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const submit = React.useCallback(
    async (p: string) => {
      setBusy(true);
      const res = await verifyPin(p);
      setBusy(false);
      if (res.ok) onUnlock();
      else {
        setError(true);
        setPin("");
      }
    },
    [onUnlock],
  );

  const press = (d: string) => {
    if (busy) return;
    setError(false);
    setPin((p) => (p.length < 6 ? p + d : p));
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter" && pin.length >= 4) submit(pin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-bg px-6" role="dialog" aria-modal="true" aria-label="Application verrouillée">
      <Lock className="mb-4 size-6 text-muted" />
      <p className="text-[19px] font-semibold">Application verrouillée</p>
      <p className="mt-1 text-sm text-muted">{error ? <span className="text-debt">Code incorrect, réessayez.</span> : "Entrez votre code pour continuer."}</p>
      <div className="my-7 flex gap-3" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className={cn("size-3 rounded-full border transition-colors", i < pin.length ? "border-ink bg-ink" : "border-rule-strong", error && "border-debt")} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="tnum size-[68px] rounded-full bg-surface text-[22px] font-medium active:bg-surface-2 md:hover:bg-surface-2">
            {d}
          </button>
        ))}
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Effacer" className="flex size-[68px] items-center justify-center rounded-full text-muted active:bg-surface">
          <Delete className="size-6" />
        </button>
        <button type="button" onClick={() => press("0")} className="tnum size-[68px] rounded-full bg-surface text-[22px] font-medium active:bg-surface-2 md:hover:bg-surface-2">
          0
        </button>
        <button
          type="button"
          disabled={pin.length < 4 || busy}
          onClick={() => submit(pin)}
          className="size-[68px] rounded-full bg-accent text-[15px] font-semibold text-white disabled:bg-surface-2 disabled:text-faint"
        >
          OK
        </button>
      </div>
      <form action={logout} className="mt-8">
        <button type="submit" className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline">
          Code oublié ? Se reconnecter avec le mot de passe
        </button>
      </form>
    </div>
  );
}

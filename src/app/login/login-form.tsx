"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { login } from "@/server/auth-actions";
import { Button, Field, Input } from "@/components/ui/core";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = React.useActionState(login, {});
  const [show, setShow] = React.useState(false);

  // After logout, drop pages cached for offline use so nothing stays readable on the device.
  React.useEffect(() => {
    if (!("caches" in window)) return;
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k))))
      .catch(() => {});
  }, []);
  return (
    <form action={action} className="mt-8 flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Identifiant" htmlFor="username">
        <Input id="username" name="username" autoComplete="username" autoCapitalize="none" required autoFocus={!state?.username} defaultValue={state?.username} key={state?.username ?? ""} />
      </Field>
      <Field label="Mot de passe" htmlFor="password">
        <div className="relative">
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-11" autoFocus={!!state?.username} key={state?.error ?? ""} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-[5px] text-muted hover:bg-surface hover:text-ink"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      {state?.error ? (
        <p role="alert" className="rounded-sm bg-debt-soft px-3 py-2 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-1 w-full">
        Se connecter
      </Button>
    </form>
  );
}

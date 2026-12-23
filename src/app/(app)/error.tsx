"use client";

import { Button } from "@/components/ui/core";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 py-16">
      <h1 className="text-[22px] font-bold">Cette page n&apos;a pas pu s&apos;afficher</h1>
      <p className="max-w-md text-sm text-muted">
        Vérifiez votre connexion puis réessayez. Si le problème continue, la base de données est peut-être indisponible.
        {error.digest ? <span className="mt-1 block text-[12px] text-faint">Référence : {error.digest}</span> : null}
      </p>
      <Button variant="primary" onClick={reset}>
        Réessayer
      </Button>
    </div>
  );
}

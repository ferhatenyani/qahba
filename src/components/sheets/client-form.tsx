"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useData } from "@/components/app/provider";
import { Button, Field, Input, Textarea } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { report } from "@/components/ui/toast";
import { saveClient } from "@/server/actions";
import type { SheetProps } from "./host";

export function ClientForm({ spec: sp, open, onClose }: SheetProps) {
  const { L } = useData();
  const router = useRouter();
  const isEdit = sp.id !== "new";
  const c = isEdit ? L.clientById.get(Number(sp.id)) : undefined;
  const [name, setName] = React.useState(c?.name ?? "");
  const [phone, setPhone] = React.useState(c?.phone ?? "");
  const [city, setCity] = React.useState(c?.city ?? "");
  const [address, setAddress] = React.useState(c?.address ?? "");
  const [notes, setNotes] = React.useState(c?.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Indiquez le nom du client.");
    start(async () => {
      const res = await saveClient({ id: c?.id, name, phone, city, address, notes });
      if (res.ok) {
        report(res);
        if (isEdit) onClose();
        else router.push(`/clients/${res.data!.id}`, { transitionTypes: ["nav"] });
      } else setError(res.error);
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={isEdit ? "Modifier le client" : "Nouveau client"}
      width="sm"
      footer={
        <Button type="submit" form="client-form" variant="primary" size="lg" loading={pending} className="w-full md:ml-auto md:w-auto">
          {isEdit ? "Enregistrer" : "Ajouter le client"}
        </Button>
      }
    >
      <form id="client-form" onSubmit={submit} className="flex flex-col gap-5 p-4 md:p-5">
        <Field label="Nom du client">
          <Input autoFocus={!isEdit} value={name} onChange={(e) => setName(e.target.value)} placeholder="ex : Supérette Amine" />
        </Field>
        <Field label="Téléphone (facultatif)">
          <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0550 00 00 00" />
        </Field>
        <Field label="Ville (facultatif)">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="ex : Blida" />
        </Field>
        <Field label="Adresse (facultatif)">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Notes (facultatif)">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
        {error ? (
          <p role="alert" className="rounded-md bg-debt-soft px-3 py-2.5 text-[14px] text-debt">
            {error}
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}

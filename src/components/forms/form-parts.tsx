"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { Button, Field } from "@/components/ui/core";
import { report, toast } from "@/components/ui/toast";
import { CustomEditor } from "@/components/table/custom-cell";
import { useApp } from "@/components/app/provider";
import { restore, softDelete, type Entity } from "@/server/actions";
import type { Custom } from "@/lib/types";

export function CustomFields({ entity, value, onChange }: { entity: string; value: Custom; onChange: (v: Custom) => void }) {
  const { lookups } = useApp();
  const fields = lookups.fields.filter((f) => f.entity === entity);
  if (!fields.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => (
        <Field key={f.id} label={f.label}>
          <CustomEditor field={f} value={value?.[f.key]} onChange={(v) => onChange({ ...value, [f.key]: v })} />
        </Field>
      ))}
    </div>
  );
}

export function FormFooter({
  onCancel,
  saving,
  submitLabel,
  deleteEntity,
  deleteId,
  onDeleted,
  extra,
  formId,
}: {
  onCancel: () => void;
  saving: boolean;
  submitLabel: string;
  deleteEntity?: Entity;
  deleteId?: number;
  onDeleted?: () => void;
  extra?: React.ReactNode;
  formId: string;
}) {
  const { mutated } = useApp();
  return (
    <>
      {deleteEntity && deleteId ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Supprimer"
          className="text-debt hover:bg-debt-soft hover:text-debt"
          onClick={async () => {
            const res = await softDelete(deleteEntity, [deleteId]);
            if (res.ok) {
              onDeleted?.();
              mutated();
              toast(res.message ?? "Supprimé", {
                action: { label: "Annuler", onClick: async () => { report(await restore(deleteEntity, [deleteId], res.data!.at)); mutated(); } },
              });
            } else report(res);
          }}
        >
          <Trash2 />
        </Button>
      ) : null}
      <div className="flex-1" />
      {extra}
      <Button onClick={onCancel}>Annuler</Button>
      <Button variant="primary" type="submit" form={formId} loading={saving}>
        {submitLabel}
      </Button>
    </>
  );
}

export function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b border-rule px-4 py-5 last:border-0 md:px-5">
      {title ? <h3 className="text-[13px] font-semibold text-ink-2">{title}</h3> : null}
      {children}
    </section>
  );
}

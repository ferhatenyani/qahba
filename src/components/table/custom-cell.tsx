"use client";

import * as React from "react";
import { Pencil } from "lucide-react";
import { Button, Input, NumberInput, Switch, cn, toNumber } from "@/components/ui/core";
import { Popover, PopoverContent, PopoverTrigger, Select } from "@/components/ui/overlay";
import { DatePicker } from "@/components/ui/pickers";
import { report } from "@/components/ui/toast";
import { updateCustom, type CustomEntity } from "@/server/actions";
import { date as fmtDate } from "@/lib/format";
import type { FieldDef } from "@/lib/types";
import type { Column } from "./types";
import { useApp } from "@/components/app/provider";

export function displayCustom(field: FieldDef, v: unknown) {
  if (v == null || v === "") return "";
  if (field.type === "checkbox") return v ? "Oui" : "Non";
  if (field.type === "date") return fmtDate(String(v), "num");
  if (field.type === "number") return new Intl.NumberFormat("fr-FR").format(Number(v));
  return String(v);
}

export function CustomEditor({ field, value, onChange }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  if (field.type === "checkbox") return <Switch checked={!!value} onCheckedChange={onChange} aria-label={field.label} />;
  if (field.type === "date") return <DatePicker value={(value as string) ?? null} onChange={onChange} clearable />;
  if (field.type === "number") return <NumberInput value={(value as string) ?? ""} onChange={(v) => onChange(v === "" ? null : toNumber(v))} />;
  if (field.type === "select")
    return <Select value={(value as string) ?? null} onChange={onChange} options={field.options.map((o) => ({ value: o, label: o }))} />;
  return <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

function CustomCell({ entity, id, field, value }: { entity: CustomEntity; id: number; field: FieldDef; value: unknown }) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<unknown>(value);
  const [saving, setSaving] = React.useState(false);
  const { mutated } = useApp();
  const save = async (v: unknown) => {
    setSaving(true);
    const res = await updateCustom(entity, id, field.key, v);
    setSaving(false);
    if (report(res)) {
      setOpen(false);
      mutated();
    }
  };
  const text = displayCustom(field, value);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setDraft(value);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn("group/cc -mx-1.5 flex w-[calc(100%+12px)] items-center gap-1 rounded-[5px] px-1.5 py-1 text-left hover:bg-accent-soft", !text && "text-faint")}
        >
          <span className="min-w-0 flex-1 truncate">{text || "—"}</span>
          <Pencil className="size-3 shrink-0 text-accent opacity-0 group-hover/cc:opacity-100" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-3" align="start">
        <div onClick={(e) => e.stopPropagation()}>
          <p className="mb-2 text-[13px] font-medium text-ink-2">{field.label}</p>
          <CustomEditor field={field} value={draft} onChange={setDraft} />
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button size="sm" variant="primary" loading={saving} onClick={() => save(draft)}>
              Enregistrer
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function customColumns<T extends { id: number; custom: Record<string, unknown> }>(
  fields: FieldDef[],
  entity: CustomEntity,
): Column<T>[] {
  return fields
    .filter((f) => f.entity === entity)
    .map((f) => ({
      id: `cf_${f.key}`,
      header: f.label,
      type: f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "select" ? "enum" : f.type === "checkbox" ? "boolean" : "text",
      options: f.type === "select" ? f.options.map((o) => ({ value: o, label: o })) : undefined,
      value: (r: T) => r.custom?.[f.key] ?? null,
      exportValue: (r: T) => displayCustom(f, r.custom?.[f.key]) || null,
      cell: (r: T) => <CustomCell entity={entity} id={r.id} field={f} value={r.custom?.[f.key]} />,
      width: 150,
      field: f,
    }));
}

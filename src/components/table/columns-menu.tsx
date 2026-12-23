"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Bookmark, Columns3, Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Field, Input, Segmented, Switch, cn } from "@/components/ui/core";
import { Dialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger, Select } from "@/components/ui/overlay";
import { report } from "@/components/ui/toast";
import { createField, deleteField, deleteView, listViews, saveView, type CustomEntity } from "@/server/actions";
import type { FieldType } from "@/db/schema";
import { useApp } from "@/components/app/provider";
import type { Column, TableState } from "./types";

export function ColumnsMenu<T>({
  columns,
  state,
  setState,
  customEntity,
  onReset,
}: {
  columns: Column<T>[];
  state: TableState;
  setState: (fn: (s: TableState) => TableState) => void;
  customEntity?: CustomEntity;
  onReset: () => void;
}) {
  const [adding, setAdding] = React.useState(false);
  const ordered = state.order.map((id) => columns.find((c) => c.id === id)).filter(Boolean) as Column<T>[];
  const move = (id: string, dir: -1 | 1) =>
    setState((s) => {
      const order = [...s.order];
      const i = order.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= order.length) return s;
      [order[i], order[j]] = [order[j], order[i]];
      return { ...s, order };
    });
  const visibleCount = ordered.filter((c) => state.visible[c.id] !== false).length;

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="secondary" size="icon" aria-label="Colonnes et affichage">
            <Columns3 />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[320px] p-0">
          <div className="flex items-center justify-between px-3 pb-2 pt-3">
            <p className="text-sm font-semibold">Colonnes</p>
            <span className="text-[12px] text-muted">
              {visibleCount} / {ordered.length} affichées
            </span>
          </div>
          <div className="max-h-[300px] overflow-y-auto px-1">
            {ordered.map((c, i) => {
              const on = state.visible[c.id] !== false;
              return (
                <div key={c.id} className="group flex h-9 items-center gap-2.5 rounded-[6px] px-2 hover:bg-surface">
                  <Checkbox
                    checked={on}
                    aria-label={`Afficher ${c.header}`}
                    onCheckedChange={(v) => setState((s) => ({ ...s, visible: { ...s.visible, [c.id]: v } }))}
                  />
                  <span className={cn("min-w-0 flex-1 truncate text-sm", !on && "text-muted")}>
                    {c.header}
                    {c.field ? <span className="ml-1.5 text-[11px] text-faint">perso</span> : null}
                  </span>
                  <div className="flex opacity-100 md:opacity-0 md:group-hover:opacity-100">
                    <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => move(c.id, -1)} className="flex size-7 items-center justify-center rounded-[5px] text-muted hover:bg-bg hover:text-ink disabled:opacity-30">
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button type="button" aria-label="Descendre" disabled={i === ordered.length - 1} onClick={() => move(c.id, 1)} className="flex size-7 items-center justify-center rounded-[5px] text-muted hover:bg-bg hover:text-ink disabled:opacity-30">
                      <ArrowDown className="size-3.5" />
                    </button>
                    {c.field ? <DeleteFieldButton id={c.field.id} label={c.header} /> : null}
                  </div>
                </div>
              );
            })}
          </div>
          {customEntity ? (
            <div className="px-1 pb-1">
              <button type="button" onClick={() => setAdding(true)} className="flex h-9 w-full items-center gap-2 rounded-[6px] px-2 text-sm font-medium text-accent hover:bg-accent-soft">
                <Plus className="size-4" /> Ajouter une colonne
              </button>
            </div>
          ) : null}
          <div className="flex flex-col gap-3 border-t border-rule px-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-ink-2">Densité</span>
              <Segmented
                size="sm"
                value={state.density}
                onChange={(v) => setState((s) => ({ ...s, density: v }))}
                options={[
                  { value: "comfortable", label: "Aérée" },
                  { value: "compact", label: "Compacte" },
                ]}
              />
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[13px] text-ink-2">Figer la première colonne</span>
              <Switch checked={state.pinFirst} onCheckedChange={(v) => setState((s) => ({ ...s, pinFirst: v }))} />
            </label>
            <button type="button" onClick={onReset} className="self-start text-[13px] text-muted underline-offset-2 hover:text-ink hover:underline">
              Réinitialiser l&apos;affichage
            </button>
          </div>
        </PopoverContent>
      </Popover>
      {customEntity ? <AddFieldDialog open={adding} onOpenChange={setAdding} entity={customEntity} onCreated={(key) => setState((s) => ({ ...s, order: [...s.order, `cf_${key}`] }))} /> : null}
    </>
  );
}

function DeleteFieldButton({ id, label }: { id: number; label: string }) {
  const { mutated } = useApp();
  const [confirm, setConfirm] = React.useState(false);
  return (
    <>
      <button type="button" aria-label={`Supprimer la colonne ${label}`} onClick={() => setConfirm(true)} className="flex size-7 items-center justify-center rounded-[5px] text-muted hover:bg-debt-soft hover:text-debt">
        <Trash2 className="size-3.5" />
      </button>
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        size="sm"
        title={`Supprimer la colonne « ${label} » ?`}
        description="Les valeurs saisies dans cette colonne ne seront plus affichées."
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Annuler</Button>
            <Button
              variant="debt"
              onClick={async () => {
                if (report(await deleteField(id))) mutated();
                setConfirm(false);
              }}
            >
              Supprimer la colonne
            </Button>
          </>
        }
      />
    </>
  );
}

const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: "text", label: "Texte" },
  { value: "number", label: "Nombre" },
  { value: "date", label: "Date" },
  { value: "select", label: "Liste de choix" },
  { value: "checkbox", label: "Oui / Non" },
];

function AddFieldDialog({
  open,
  onOpenChange,
  entity,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  entity: CustomEntity;
  onCreated: (key: string) => void;
}) {
  const [label, setLabel] = React.useState("");
  const [type, setType] = React.useState<FieldType>("text");
  const [options, setOptions] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { mutated } = useApp();
  const submit = async () => {
    setSaving(true);
    const res = await createField({ entity, label, type, options: options.split(/[,\n]/) });
    setSaving(false);
    if (report(res) && res.ok) {
      onCreated(res.data!.key);
      mutated();
      onOpenChange(false);
      setLabel("");
      setOptions("");
      setType("text");
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Ajouter une colonne"
      description="La colonne apparaît dans le tableau et dans les fiches. Vous pouvez la remplir directement dans le tableau."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button variant="primary" loading={saving} onClick={submit} disabled={!label.trim()}>
            Ajouter la colonne
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nom de la colonne">
          <Input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Jour de livraison" />
        </Field>
        <Field label="Type">
          <Select value={type} onChange={(v) => setType(v as FieldType)} options={FIELD_TYPES} />
        </Field>
        {type === "select" ? (
          <Field label="Choix possibles" hint="Séparez les choix par des virgules.">
            <Input value={options} onChange={(e) => setOptions(e.target.value)} placeholder="Ex. Dimanche, Mardi, Jeudi" />
          </Field>
        ) : null}
      </form>
    </Dialog>
  );
}

/* ---------------- Saved views ---------------- */

export function ViewsMenu({
  tableId,
  state,
  apply,
}: {
  tableId: string;
  state: TableState;
  apply: (s: Partial<TableState>) => void;
}) {
  const [views, setViews] = React.useState<{ id: number; name: string; state: Record<string, unknown> }[]>([]);
  const [naming, setNaming] = React.useState(false);
  const [name, setName] = React.useState("");
  const load = React.useCallback(() => listViews(tableId).then(setViews).catch(() => {}), [tableId]);
  return (
    <>
      <Menu onOpenChange={(o) => o && load()}>
        <MenuTrigger asChild>
          <Button variant="secondary" size="icon" aria-label="Vues enregistrées">
            <Bookmark />
          </Button>
        </MenuTrigger>
        <MenuContent align="end" className="w-[260px]">
          <MenuLabel>Vues enregistrées</MenuLabel>
          {views.length === 0 ? <p className="px-2.5 pb-2 text-[13px] text-muted">Aucune vue pour l&apos;instant.</p> : null}
          {views.map((v) => (
            <div key={v.id} className="group flex items-center">
              <div className="flex-1">
                <MenuItem onSelect={() => apply(v.state as Partial<TableState>)}>{v.name}</MenuItem>
              </div>
              <button
                type="button"
                aria-label={`Supprimer la vue ${v.name}`}
                onClick={async () => {
                  report(await deleteView(v.id));
                  load();
                }}
                className="mr-1 flex size-7 items-center justify-center rounded-[5px] text-faint hover:bg-debt-soft hover:text-debt"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          <MenuSeparator />
          <MenuItem icon={<Plus />} onSelect={() => setNaming(true)}>
            Enregistrer la vue actuelle
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog
        open={naming}
        onOpenChange={setNaming}
        size="sm"
        title="Enregistrer la vue"
        description="Les filtres, le tri et les colonnes affichées seront retrouvés en un clic."
        footer={
          <>
            <Button onClick={() => setNaming(false)}>Annuler</Button>
            <Button
              variant="primary"
              disabled={!name.trim()}
              onClick={async () => {
                const { search: _s, ...rest } = state;
                void _s;
                if (report(await saveView(tableId, name, rest as unknown as Record<string, unknown>))) {
                  setNaming(false);
                  setName("");
                }
              }}
            >
              Enregistrer la vue
            </Button>
          </>
        }
      >
        <Field label="Nom">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Créances Alger" />
        </Field>
      </Dialog>
    </>
  );
}

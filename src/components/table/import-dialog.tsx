"use client";

import * as React from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Button, cn } from "@/components/ui/core";
import { Dialog, Select } from "@/components/ui/overlay";
import { report, toast } from "@/components/ui/toast";
import { useApp } from "@/components/app/provider";
import { exportExcel, readExcel } from "@/lib/export";
import { normalize } from "@/lib/format";
import { importRows } from "@/server/actions";

export type ImportField = { key: string; label: string; required?: boolean; aliases?: string[]; example?: string | number };
export type ImportConfig = {
  entity: "client" | "product" | "payment" | "expense" | "order";
  title: string;
  fields: ImportField[];
  help?: string;
};

const NONE = "__none__";

export function ImportDialog({ open, onOpenChange, config }: { open: boolean; onOpenChange: (v: boolean) => void; config: ImportConfig }) {
  const { mutated } = useApp();
  const [file, setFile] = React.useState<{ name: string; headers: string[]; rows: Record<string, unknown>[] } | null>(null);
  const [map, setMap] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<{ created: number; skipped: number; errors: string[] } | null>(null);
  const [drag, setDrag] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setMap({});
    setResult(null);
  };

  const load = async (f: File) => {
    try {
      const data = await readExcel(f);
      if (!data.rows.length) {
        toast("Ce fichier ne contient aucune ligne.", { tone: "error" });
        return;
      }
      const auto: Record<string, string> = {};
      for (const fld of config.fields) {
        const cands = [fld.label, fld.key, ...(fld.aliases ?? [])].map(normalize);
        const hit = data.headers.find((h) => cands.includes(normalize(h))) ?? data.headers.find((h) => cands.some((c) => normalize(h).includes(c) || c.includes(normalize(h))));
        if (hit) auto[fld.key] = hit;
      }
      setMap(auto);
      setFile({ name: f.name, ...data });
    } catch {
      toast("Impossible de lire ce fichier. Utilisez un fichier Excel (.xlsx).", { tone: "error" });
    }
  };

  const mapped = file
    ? file.rows.map((r) => Object.fromEntries(config.fields.map((f) => [f.key, map[f.key] ? r[map[f.key]] : null])))
    : [];
  const missing = config.fields.filter((f) => f.required && !map[f.key]);

  const run = async () => {
    setBusy(true);
    const res = await importRows(config.entity, mapped.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v]))));
    setBusy(false);
    if (report(res) && res.ok) {
      setResult(res.data!);
      mutated();
    }
  };

  const template = () =>
    exportExcel(`modele-${config.entity}`, [
      { name: config.title, headers: config.fields.map((f) => f.label), rows: [config.fields.map((f) => f.example ?? "")] },
    ]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setTimeout(reset, 200);
      }}
      size="lg"
      title={`Importer : ${config.title}`}
      description={!file ? (config.help ?? "Chaque ligne du fichier devient une fiche. La première ligne doit contenir les titres des colonnes.") : `${file.name} : ${file.rows.length} ligne(s) trouvée(s)`}
      footer={
        result ? (
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Terminé
          </Button>
        ) : file ? (
          <>
            <Button onClick={reset}>Changer de fichier</Button>
            <Button variant="primary" loading={busy} disabled={missing.length > 0} onClick={run}>
              Importer {file.rows.length} ligne(s)
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={template}>
            <FileSpreadsheet /> Télécharger un modèle
          </Button>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3 py-2">
          <p className="text-[15px]">
            <span className="font-semibold text-paid">{result.created} importée(s)</span>
            {result.skipped ? <span className="text-muted">, {result.skipped} ignorée(s)</span> : null}
          </p>
          {result.errors.length ? (
            <ul className="max-h-48 overflow-y-auto rounded-sm bg-surface p-3 text-[13px] text-ink-2">
              {result.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : !file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files[0];
            if (f) load(f);
          }}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-6 py-12 text-center transition-colors",
            drag ? "border-accent bg-accent-soft" : "border-rule-strong hover:bg-surface",
          )}
        >
          <Upload className="size-6 text-muted" />
          <p className="text-[15px] font-medium">Glissez un fichier Excel ici</p>
          <p className="text-sm text-muted">ou cliquez pour le choisir (.xlsx)</p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) load(f);
              e.target.value = "";
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold">Correspondance des colonnes</p>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {config.fields.map((f) => (
                <div key={f.key} className="flex items-center gap-2">
                  <span className="w-[42%] shrink-0 truncate text-[13px] text-ink-2">
                    {f.label}
                    {f.required ? <span className="text-debt"> *</span> : null}
                  </span>
                  <Select
                    size="sm"
                    value={map[f.key] ?? NONE}
                    onChange={(v) => setMap((m) => ({ ...m, [f.key]: v === NONE ? "" : v }))}
                    options={[{ value: NONE, label: "Ne pas importer" }, ...file.headers.map((h) => ({ value: h, label: h }))]}
                  />
                </div>
              ))}
            </div>
            {missing.length ? <p className="mt-2 text-[13px] text-debt">Choisissez une colonne pour : {missing.map((m) => m.label).join(", ")}.</p> : null}
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Aperçu</p>
            <div className="overflow-x-auto rounded-sm border border-rule">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-surface">
                    {config.fields
                      .filter((f) => map[f.key])
                      .map((f) => (
                        <th key={f.key} className="whitespace-nowrap px-2.5 py-2 text-left font-medium text-ink-2">
                          {f.label}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {mapped.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-t border-rule">
                      {config.fields
                        .filter((f) => map[f.key])
                        .map((f) => (
                          <td key={f.key} className="max-w-[180px] truncate whitespace-nowrap px-2.5 py-1.5">
                            {r[f.key] instanceof Date ? (r[f.key] as Date).toLocaleDateString("fr-FR") : String(r[f.key] ?? "")}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

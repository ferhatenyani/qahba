"use client";

import * as React from "react";
import { Tabs as RTabs } from "radix-ui";
import { Camera, Trash2 } from "lucide-react";
import { Button, cn } from "@/components/ui/core";
import { Dialog } from "@/components/ui/overlay";
import { report, toast } from "@/components/ui/toast";
import { deleteAttachment, uploadAttachment } from "@/server/actions";
import { useApp } from "@/components/app/provider";

export function Tabs({
  tabs,
  defaultValue,
  className,
}: {
  tabs: { value: string; label: string; count?: number; content: React.ReactNode }[];
  defaultValue?: string;
  className?: string;
}) {
  return (
    <RTabs.Root defaultValue={defaultValue ?? tabs[0]?.value} className={cn("flex flex-col", className)}>
      <RTabs.List className="sticky top-0 z-[2] flex gap-1 overflow-x-auto border-b border-rule bg-bg px-4 md:px-5">
        {tabs.map((t) => (
          <RTabs.Trigger
            key={t.value}
            value={t.value}
            className="relative flex h-11 shrink-0 items-center gap-1.5 px-2 text-sm font-medium text-muted outline-none hover:text-ink data-[state=active]:text-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-1 data-[state=active]:after:bottom-0 data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-accent focus-visible:bg-surface"
          >
            {t.label}
            {t.count ? <span className="tnum text-[12px] text-faint">{t.count}</span> : null}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {tabs.map((t) => (
        <RTabs.Content key={t.value} value={t.value} className="outline-none">
          {t.content}
        </RTabs.Content>
      ))}
    </RTabs.Root>
  );
}

export function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-ink">{children}</dd>
    </div>
  );
}

export function ListRow({
  onClick,
  title,
  sub,
  right,
  rightSub,
}: {
  onClick?: () => void;
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  rightSub?: React.ReactNode;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left md:px-5", onClick && "hover:bg-surface active:bg-surface")}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink">{title}</div>
        {sub ? <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 truncate text-[13px] text-muted">{sub}</div> : null}
      </div>
      {right || rightSub ? (
        <div className="shrink-0 text-right">
          <div className="text-sm">{right}</div>
          {rightSub ? <div className="mt-0.5 text-[12px]">{rightSub}</div> : null}
        </div>
      ) : null}
    </Comp>
  );
}

export function Loading() {
  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="skeleton h-16 w-full" />
      <div className="skeleton h-4 w-2/3" />
      <div className="skeleton h-4 w-1/2" />
      <div className="skeleton mt-4 h-40 w-full" />
    </div>
  );
}

export function NotFound({ text = "Cet élément n'existe plus." }: { text?: string }) {
  return <p className="px-5 py-12 text-center text-sm text-muted">{text}</p>;
}

/* ---------------- Photos ---------------- */

async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}

export function Photos({
  entity,
  entityId,
  files,
}: {
  entity: "order" | "expense";
  entityId: number;
  files: { id: number; url: string; name: string }[];
}) {
  const { mutated } = useApp();
  const [busy, setBusy] = React.useState(false);
  const [view, setView] = React.useState<{ id: number; url: string; name: string } | null>(null);
  const ref = React.useRef<HTMLInputElement>(null);

  const upload = async (list: FileList) => {
    setBusy(true);
    for (const f of Array.from(list)) {
      const blob = await shrink(f);
      const fd = new FormData();
      fd.append("file", new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: blob.type || "image/jpeg" }));
      fd.append("entity", entity);
      fd.append("entityId", String(entityId));
      const res = await uploadAttachment(fd);
      if (!res.ok) toast(res.error, { tone: "error" });
    }
    setBusy(false);
    toast(list.length > 1 ? `${list.length} photos ajoutées` : "Photo ajoutée");
    mutated();
  };

  return (
    <div className="px-4 md:px-5">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {files.map((f) => (
          <button key={f.id} type="button" onClick={() => setView(f)} className="aspect-square overflow-hidden rounded-sm border border-rule bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={f.name} loading="lazy" className="size-full object-cover" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => ref.current?.click()}
          disabled={busy}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-rule-strong text-[12px] font-medium text-muted hover:bg-surface hover:text-ink disabled:opacity-50"
        >
          <Camera className="size-5" />
          {busy ? "Envoi…" : "Ajouter"}
        </button>
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files);
          e.target.value = "";
        }}
      />
      <Dialog
        open={!!view}
        onOpenChange={(o) => !o && setView(null)}
        size="lg"
        title={view?.name ?? ""}
        footer={
          <>
            <Button
              variant="danger"
              onClick={async () => {
                if (!view) return;
                if (report(await deleteAttachment(view.id))) {
                  setView(null);
                  mutated();
                }
              }}
            >
              <Trash2 /> Supprimer la photo
            </Button>
            <a href={view?.url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-sm border border-rule-strong px-3.5 text-sm font-medium hover:bg-surface">
              Ouvrir en grand
            </a>
          </>
        }
      >
        {view ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={view.url} alt={view.name} className="max-h-[65dvh] w-full rounded-sm object-contain" />
        ) : null}
      </Dialog>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-4 pb-1.5 pt-5 md:px-5">
      <h3 className="text-[13px] font-semibold text-ink-2">{children}</h3>
      {action}
    </div>
  );
}

"use client";

import * as React from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Checkbox as RCheckbox, Switch as RSwitch, Tooltip as RTooltip } from "radix-ui";
import { Check, Minus, Loader2 } from "lucide-react";
import type { Tone } from "@/lib/labels";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* ---------------- Button ---------------- */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "debt";
  size?: "sm" | "md" | "lg" | "icon" | "icon-sm";
  loading?: boolean;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, className, children, disabled, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors duration-100 disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        size === "sm" && "h-8 rounded-sm px-2.5 text-[13px]",
        size === "md" && "h-11 rounded-md px-4 text-[15px] md:h-9 md:rounded-sm md:px-3.5 md:text-sm",
        size === "lg" && "h-12 rounded-md px-5 text-[16px] md:h-11 md:text-[15px]",
        size === "icon" && "size-11 rounded-md md:size-9 md:rounded-sm",
        size === "icon-sm" && "size-8 rounded-sm",
        variant === "primary" && "bg-accent text-white hover:bg-accent-hover active:bg-accent-hover",
        variant === "secondary" && "border border-rule-strong bg-bg text-ink hover:bg-surface active:bg-surface-2",
        variant === "ghost" && "text-ink-2 hover:bg-surface hover:text-ink active:bg-surface-2",
        variant === "danger" && "border border-rule-strong bg-bg text-debt hover:bg-debt-soft hover:border-debt/40",
        variant === "debt" && "bg-debt text-white hover:bg-debt/90",
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" /> : null}
      {children}
    </button>
  );
});

/* ---------------- Inputs ---------------- */

/** Field shares an id with the control inside it so the label is linked. */
const FieldIdContext = React.createContext<string | undefined>(undefined);
export function useFieldId(id?: string) {
  const ctx = React.useContext(FieldIdContext);
  return id ?? ctx;
}

export const inputClass =
  "h-12 w-full rounded-md border border-rule-strong bg-bg px-3.5 text-[16px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-faint hover:border-faint focus:border-accent focus:ring-[3px] focus:ring-accent/15 disabled:bg-surface disabled:text-muted md:h-10 md:rounded-sm md:px-3 md:text-sm";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, id, ...props },
  ref,
) {
  const fid = useFieldId(id);
  return <input ref={ref} id={fid} className={cn(inputClass, className)} {...props} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, id, ...props }, ref) {
    const fid = useFieldId(id);
    return <textarea ref={ref} id={fid} className={cn(inputClass, "h-auto min-h-20 resize-y py-2 leading-snug", className)} {...props} />;
  },
);

/** Number input that accepts French commas and keeps a string while typing. */
export function NumberInput({
  value,
  onChange,
  suffix,
  className,
  inputClassName,
  id,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number | string | null | undefined;
  onChange: (v: string) => void;
  suffix?: string;
  inputClassName?: string;
}) {
  const fid = useFieldId(id);
  return (
    <div className={cn("relative", className)}>
      <input
        id={fid}
        inputMode="decimal"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,\-\s]/g, ""))}
        className={cn(inputClass, "tnum text-right", suffix && "pr-10", inputClassName)}
        {...props}
      />
      {suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-muted">{suffix}</span>
      ) : null}
    </div>
  );
}

export function toNumber(v: unknown, fallback = 0) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const auto = React.useId();
  const fid = htmlFor ?? auto;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label ? (
        <label htmlFor={fid} className="text-[14px] font-medium text-ink-2 md:text-[13px]">
          {label}
        </label>
      ) : null}
      <FieldIdContext.Provider value={fid}>{children}</FieldIdContext.Provider>
      {error ? <p className="text-[13px] text-debt">{error}</p> : hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}

/* ---------------- Checkbox / Switch ---------------- */

export function Checkbox({
  checked,
  onCheckedChange,
  className,
  ...props
}: {
  checked: boolean | "indeterminate";
  onCheckedChange: (v: boolean) => void;
  className?: string;
  "aria-label"?: string;
  id?: string;
}) {
  return (
    <RCheckbox.Root
      checked={checked}
      onCheckedChange={(v) => onCheckedChange(v === true)}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "relative flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-rule-strong bg-bg transition-colors hover:border-muted data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent",
        "before:absolute before:-inset-2.5 before:content-['']",
        className,
      )}
      {...props}
    >
      <RCheckbox.Indicator className="text-white">
        {checked === "indeterminate" ? <Minus className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}
      </RCheckbox.Indicator>
    </RCheckbox.Root>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  id,
  ...props
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  id?: string;
  "aria-label"?: string;
}) {
  return (
    <RSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      className="relative h-[22px] w-[38px] shrink-0 rounded-full bg-rule-strong transition-colors data-[state=checked]:bg-accent"
      {...props}
    >
      <RSwitch.Thumb className="block size-[18px] translate-x-[2px] rounded-full bg-white transition-transform duration-150 data-[state=checked]:translate-x-[18px]" />
    </RSwitch.Root>
  );
}

/* ---------------- Badge ---------------- */

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-[5px] px-1.5 text-[12px] font-medium",
        tone === "neutral" && "bg-surface-2 text-ink-2",
        tone === "debt" && "bg-debt-soft text-debt",
        tone === "paid" && "bg-paid-soft text-paid",
        tone === "due" && "bg-due-soft text-due",
        tone === "accent" && "bg-accent-soft text-accent",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Tag({ children, onRemove }: { children: React.ReactNode; onRemove?: () => void }) {
  return (
    <span className="inline-flex h-[22px] items-center gap-1 rounded-[5px] border border-rule px-1.5 text-[12px] text-ink-2">
      {children}
      {onRemove ? (
        <button type="button" aria-label="Retirer" onClick={onRemove} className="-mr-0.5 text-faint hover:text-debt">
          ×
        </button>
      ) : null}
    </span>
  );
}

/* ---------------- Tooltip ---------------- */

export function Tip({ label, children, side = "top" }: { label: React.ReactNode; children: React.ReactElement; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <RTooltip.Root delayDuration={350}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="float-in z-[80] rounded-[5px] bg-ink px-2 py-1 text-[12px] font-medium text-white"
        >
          {label}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;

/* ---------------- Misc ---------------- */

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-rule-strong bg-bg px-1 font-sans text-[11px] text-muted">
      {children}
    </kbd>
  );
}

export function Empty({
  title,
  text,
  action,
  icon,
  className,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-14 text-center", className)}>
      {icon ? <div className="mb-1 text-faint [&_svg]:size-7">{icon}</div> : null}
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {text ? <p className="max-w-sm text-sm text-muted">{text}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Amount({
  value,
  tone,
  className,
  strong,
}: {
  value: number;
  tone?: "auto" | "debt" | "paid" | "plain";
  className?: string;
  strong?: boolean;
}) {
  const t = tone ?? "plain";
  const n = Math.round(value * 100) / 100;
  const color =
    t === "debt" || (t === "auto" && n > 0.005) ? "text-debt" : t === "paid" || (t === "auto" && n < -0.005) ? "text-paid" : "text-ink";
  const s = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
  return (
    <span className={cn("tnum whitespace-nowrap", strong && "font-semibold", color, className)}>
      {s}
      <span className="ml-1 text-[0.82em] font-normal opacity-70">DA</span>
    </span>
  );
}

export function Progress({ value, tone = "accent" }: { value: number; tone?: "accent" | "paid" | "debt" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", tone === "accent" ? "bg-accent" : tone === "paid" ? "bg-paid" : "bg-debt")}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; count?: number }[];
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="tablist" className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md bg-surface p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] font-medium transition-colors",
              size === "md" ? "h-9 px-3 text-sm md:h-8" : "h-7 px-2.5 text-[13px]",
              active ? "bg-bg text-ink shadow-[0_0_0_1px_var(--rule-strong)]" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span className={cn("tnum text-[12px]", active ? "text-muted" : "text-faint")}>{o.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Layout pieces ---------------- */

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cn("skeleton", className)} style={style} />;
}

export function Card({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-lg border border-rule bg-bg", className)} {...props}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** Big amount with label: the numbers the user reads first. */
export function Stat({
  label,
  value,
  tone = "plain",
  sub,
  className,
  size = "md",
}: {
  label: React.ReactNode;
  value: number;
  tone?: "plain" | "debt" | "paid" | "due" | "accent";
  sub?: React.ReactNode;
  className?: string;
  size?: "md" | "lg";
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="truncate text-[13px] font-medium text-muted">{label}</p>
      <p
        className={cn(
          "tnum mt-1 truncate font-semibold tracking-[-0.02em]",
          size === "lg" ? "text-[30px] leading-[1.1] md:text-[34px]" : "text-[21px] leading-tight md:text-[22px]",
          tone === "debt" && "text-debt",
          tone === "paid" && "text-paid",
          tone === "due" && "text-due",
          tone === "accent" && "text-accent",
          tone === "plain" && "text-ink",
        )}
      >
        {fmtAmount(value)}
        <span className="ml-1 text-[0.55em] font-medium text-faint">DA</span>
      </p>
      {sub ? <div className="mt-0.5 truncate text-[13px] text-muted">{sub}</div> : null}
    </div>
  );
}

function fmtAmount(v: number) {
  const n = Math.round(v * 100) / 100;
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
}

/** Chips for a small set of choices (payment method…). */
export function Chips<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-10 rounded-full border px-4 text-[14px] font-medium transition-colors md:h-8 md:px-3 md:text-[13px]",
              on ? "border-accent bg-accent-soft text-accent" : "border-rule-strong text-ink-2 hover:bg-surface",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

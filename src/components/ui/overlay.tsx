"use client";

import * as React from "react";
import { Dialog as RDialog, DropdownMenu as RMenu, Popover as RPopover, Select as RSelect } from "radix-ui";
import { Check, ChevronDown, X } from "lucide-react";
import { cn, useFieldId } from "./core";

/* ---------------- Drawer (right panel / bottom sheet) ---------------- */

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = "md",
  header,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: "sm" | "md" | "lg";
  header?: React.ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="drawer-overlay fixed inset-0 z-50" />
        <RDialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "drawer-panel fixed z-50 flex flex-col bg-bg outline-none",
            // phone: bottom sheet
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-lg",
            // desktop: right panel
            "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:rounded-none md:border-l md:border-rule",
            width === "sm" && "md:w-[440px]",
            width === "md" && "md:w-[560px]",
            width === "lg" && "md:w-[720px]",
          )}
        >
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-rule-strong md:hidden" aria-hidden />
          <div className="flex shrink-0 items-start gap-3 border-b border-rule px-4 pb-3 pt-3 md:px-5 md:pt-4">
            <div className="min-w-0 flex-1">
              <RDialog.Title className="truncate text-[17px] font-semibold leading-tight text-ink">{title}</RDialog.Title>
              {description ? <div className="mt-0.5 text-[13px] text-muted">{description}</div> : null}
            </div>
            {header}
            <RDialog.Close asChild>
              <button
                type="button"
                aria-label="Fermer"
                className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink"
              >
                <X className="size-[18px]" />
              </button>
            </RDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          {footer ? (
            <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-rule bg-bg px-4 py-3 md:px-5">{footer}</div>
          ) : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/* ---------------- Dialog (centered) ---------------- */

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="drawer-overlay fixed inset-0 z-[60]" />
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-end justify-center p-0 md:items-center md:p-6">
          <RDialog.Content
            aria-describedby={undefined}
            className={cn(
              "dialog-panel pointer-events-auto flex max-h-[90dvh] w-full flex-col rounded-t-lg bg-bg outline-none md:rounded-lg md:shadow-elev",
              size === "sm" && "md:max-w-[400px]",
              size === "md" && "md:max-w-[520px]",
              size === "lg" && "md:max-w-[720px]",
              size === "xl" && "md:max-w-[960px]",
            )}
          >
            <div className="flex items-start gap-3 px-5 pb-2 pt-5">
              <div className="min-w-0 flex-1">
                <RDialog.Title className="text-[17px] font-semibold text-ink">{title}</RDialog.Title>
                {description ? <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description> : null}
              </div>
              <RDialog.Close asChild>
                <button type="button" aria-label="Fermer" className="-mr-2 -mt-1 flex size-9 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink">
                  <X className="size-[18px]" />
                </button>
              </RDialog.Close>
            </div>
            {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">{children}</div> : null}
            {footer ? <div className="pb-safe flex items-center justify-end gap-2 px-5 pb-5 pt-3">{footer}</div> : null}
          </RDialog.Content>
        </div>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/* ---------------- Menu ---------------- */

export const Menu = RMenu.Root;
export const MenuTrigger = RMenu.Trigger;

export function MenuContent({
  children,
  align = "start",
  className,
  side,
}: {
  children: React.ReactNode;
  align?: "start" | "end" | "center";
  className?: string;
  side?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <RMenu.Portal>
      <RMenu.Content
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={12}
        className={cn("float-in z-[70] min-w-[200px] rounded-md bg-bg p-1 shadow-elev outline-none", className)}
      >
        {children}
      </RMenu.Content>
    </RMenu.Portal>
  );
}

export function MenuItem({
  children,
  onSelect,
  icon,
  danger,
  disabled,
  shortcut,
}: {
  children: React.ReactNode;
  onSelect?: (e: Event) => void;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  shortcut?: React.ReactNode;
}) {
  return (
    <RMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-[6px] px-2.5 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 md:h-8 [&_svg]:size-4 [&_svg]:shrink-0",
        danger ? "text-debt data-[highlighted]:bg-debt-soft" : "text-ink data-[highlighted]:bg-surface",
      )}
    >
      {icon ? <span className={cn("flex", danger ? "text-debt" : "text-muted")}>{icon}</span> : null}
      <span className="flex-1">{children}</span>
      {shortcut ? <span className="text-[12px] text-faint">{shortcut}</span> : null}
    </RMenu.Item>
  );
}

export function MenuCheckItem({
  children,
  checked,
  onCheckedChange,
}: {
  children: React.ReactNode;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <RMenu.CheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      onSelect={(e) => e.preventDefault()}
      className="flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-[6px] px-2.5 text-sm text-ink outline-none data-[highlighted]:bg-surface md:h-8"
    >
      <span className={cn("flex size-4 items-center justify-center rounded-[4px] border", checked ? "border-accent bg-accent text-white" : "border-rule-strong")}>
        {checked ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      {children}
    </RMenu.CheckboxItem>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <RMenu.Label className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-faint">{children}</RMenu.Label>;
}

export function MenuSeparator() {
  return <RMenu.Separator className="-mx-1 my-1 h-px bg-rule" />;
}

export const MenuSub = RMenu.Sub;
export function MenuSubTrigger({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <RMenu.SubTrigger className="flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-[6px] px-2.5 text-sm text-ink outline-none data-[highlighted]:bg-surface data-[state=open]:bg-surface md:h-8 [&_svg]:size-4">
      {icon ? <span className="flex text-muted">{icon}</span> : null}
      <span className="flex-1">{children}</span>
      <ChevronDown className="-rotate-90 text-faint" />
    </RMenu.SubTrigger>
  );
}
export function MenuSubContent({ children }: { children: React.ReactNode }) {
  return (
    <RMenu.Portal>
      <RMenu.SubContent sideOffset={4} collisionPadding={12} className="float-in z-[71] min-w-[180px] rounded-md bg-bg p-1 shadow-elev outline-none">
        {children}
      </RMenu.SubContent>
    </RMenu.Portal>
  );
}

/* ---------------- Popover ---------------- */

export const Popover = RPopover.Root;
export const PopoverTrigger = RPopover.Trigger;
export const PopoverAnchor = RPopover.Anchor;
export const PopoverClose = RPopover.Close;

export function PopoverContent({
  children,
  align = "start",
  className,
  side,
  onOpenAutoFocus,
}: {
  children: React.ReactNode;
  align?: "start" | "end" | "center";
  className?: string;
  side?: "top" | "bottom" | "left" | "right";
  onOpenAutoFocus?: (e: Event) => void;
}) {
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={12}
        onOpenAutoFocus={onOpenAutoFocus}
        className={cn("float-in z-[70] rounded-md bg-bg shadow-elev outline-none", className)}
      >
        {children}
      </RPopover.Content>
    </RPopover.Portal>
  );
}

/* ---------------- Select ---------------- */

export function Select({
  value,
  onChange,
  options,
  placeholder = "Choisir…",
  className,
  id,
  size = "md",
  "aria-label": ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  options: { value: string; label: React.ReactNode }[];
  placeholder?: string;
  className?: string;
  id?: string;
  size?: "sm" | "md";
  "aria-label"?: string;
}) {
  const fieldId = useFieldId(id);
  return (
    <RSelect.Root value={value ?? undefined} onValueChange={onChange}>
      <RSelect.Trigger
        id={fieldId}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 rounded-sm border border-rule-strong bg-bg px-3 text-left text-ink outline-none transition-colors hover:border-faint focus:border-accent focus:ring-[3px] focus:ring-accent/15 data-[placeholder]:text-faint",
          size === "md" ? "h-10 text-[15px] md:h-9 md:text-sm" : "h-8 text-[13px]",
          className,
        )}
      >
        <span className="truncate">
          <RSelect.Value placeholder={placeholder} />
        </span>
        <RSelect.Icon>
          <ChevronDown className="size-4 text-muted" />
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className="float-in z-[75] max-h-[min(360px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md bg-bg shadow-elev"
        >
          <RSelect.Viewport className="p-1">
            {options.map((o) => (
              <RSelect.Item
                key={o.value}
                value={o.value}
                className="relative flex h-9 cursor-pointer select-none items-center rounded-[6px] pl-8 pr-3 text-sm text-ink outline-none data-[highlighted]:bg-surface data-[state=checked]:font-medium md:h-8"
              >
                <RSelect.ItemIndicator className="absolute left-2.5 text-accent">
                  <Check className="size-4" />
                </RSelect.ItemIndicator>
                <RSelect.ItemText>{o.label}</RSelect.ItemText>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

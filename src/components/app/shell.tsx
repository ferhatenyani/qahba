"use client";

import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Banknote, ChartColumn, ClipboardList, House, LogOut, Plus, Settings, UserPlus, Users } from "lucide-react";
import { Button, cn } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { logout } from "@/server/auth-actions";
import { spec, useSharedLedger, useSheets } from "./provider";

type NavItem = { href: string; label: string; short?: string; icon: React.ReactNode; badge?: number };

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const L = useSharedLedger();
  const [newOpen, setNewOpen] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setNewOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const old = L?.totals.oldOrders ?? 0;
  const nav: NavItem[] = [
    { href: "/", label: "Accueil", icon: <House /> },
    { href: "/commandes", label: "Commandes", icon: <ClipboardList />, badge: old || undefined },
    { href: "/clients", label: "Clients", icon: <Users /> },
    { href: "/statistiques", label: "Statistiques", short: "Stats", icon: <ChartColumn /> },
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="min-h-dvh md:pl-[248px]">
      {/* Desktop sidebar */}
      <aside style={{ viewTransitionName: "app-side" }} className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-rule bg-bg md:flex">
        <div className="flex h-16 items-center px-5">
          <Link href="/" transitionTypes={["nav"]} className="text-[21px] font-bold tracking-[-0.03em] text-ink">
            qehba
          </Link>
        </div>
        <div className="px-3 pb-4">
          <Button variant="primary" className="w-full justify-between" onClick={() => setNewOpen(true)}>
            <span className="flex items-center gap-2">
              <Plus /> Nouveau
            </span>
            <kbd className="rounded-[4px] bg-white/15 px-1.5 text-[11px] font-medium">N</kbd>
          </Button>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3" aria-label="Navigation principale">
          {nav.map((i) => (
            <SideLink key={i.href} item={i} active={isActive(i.href)} />
          ))}
        </nav>
        <div className="flex flex-col gap-0.5 border-t border-rule p-3">
          <SideLink item={{ href: "/parametres", label: "Paramètres", icon: <Settings /> }} active={isActive("/parametres")} />
          <form action={logout}>
            <button type="submit" className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-ink-2 hover:bg-surface hover:text-ink [&_svg]:size-[18px]">
              <LogOut /> Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header style={{ viewTransitionName: "app-top" }} className="pt-safe sticky top-0 z-30 flex h-[calc(56px+env(safe-area-inset-top))] items-center justify-between bg-bg px-4 md:hidden">
        <Link href="/" transitionTypes={["nav"]} className="text-[20px] font-bold tracking-[-0.03em]">
          qehba
        </Link>
        <Link
          href="/parametres"
          transitionTypes={["nav"]}
          aria-label="Paramètres"
          className={cn("flex size-11 items-center justify-center rounded-full", isActive("/parametres") ? "bg-accent-soft text-accent" : "text-ink-2 active:bg-surface")}
        >
          <Settings className="size-[22px]" />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[1280px] px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-2 md:px-8 md:pb-12 md:pt-8">{children}</main>

      {/* Mobile floating bottom bar */}
      <nav
        style={{ viewTransitionName: "app-nav" }}
        aria-label="Navigation"
        className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[480px] rounded-[22px] bg-bg shadow-float md:hidden"
      >
        <div className="grid h-[66px] grid-cols-5 items-center px-1">
          <BottomLink item={nav[0]} active={isActive("/")} />
          <BottomLink item={nav[1]} active={isActive("/commandes")} />
          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Nouveau"
              onClick={() => setNewOpen(true)}
              className="flex size-[52px] items-center justify-center rounded-full bg-accent text-white transition-transform active:scale-95 active:bg-accent-hover"
            >
              <Plus className="size-7" strokeWidth={2.25} />
            </button>
          </div>
          <BottomLink item={nav[2]} active={isActive("/clients")} />
          <BottomLink item={nav[3]} active={isActive("/statistiques")} />
        </div>
      </nav>

      <NewSheet open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}

function Pending({ children }: { children?: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-x-3 bottom-1 h-[2px] overflow-hidden rounded-full transition-opacity", pending ? "opacity-100" : "opacity-0")}>
      <span className="route-progress block h-full w-full origin-left rounded-full bg-accent" />
      {children}
    </span>
  );
}

function SideLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      prefetch
      transitionTypes={["nav"]}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0",
        active ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface hover:text-ink",
      )}
    >
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {item.badge ? (
        <span title="Anciennes créances" className="tnum flex h-5 min-w-5 items-center justify-center rounded-full bg-debt px-1.5 text-[11px] font-semibold text-white">
          {item.badge}
        </span>
      ) : null}
      <Pending />
    </Link>
  );
}

function BottomLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      prefetch
      transitionTypes={["nav"]}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-full flex-col items-center justify-center gap-1 text-[11.5px] font-medium transition-colors [&_svg]:size-[23px]",
        active ? "text-accent" : "text-muted active:text-ink",
      )}
    >
      <span className="relative">
        {item.icon}
        {item.badge ? <span className="absolute -right-1.5 -top-1 size-2.5 rounded-full border-2 border-bg bg-debt" /> : null}
      </span>
      {item.short ?? item.label}
      <Pending />
    </Link>
  );
}

function NewSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { open: openSheet } = useSheets();
  const go = (s: string) => {
    onOpenChange(false);
    // Let this sheet start closing before the next one slides in.
    window.setTimeout(() => openSheet(s), 120);
  };
  const Item = ({ icon, title, text, onClick, primary }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; primary?: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-4 rounded-lg border p-4 text-left transition-colors [&_svg]:size-6",
        primary ? "border-accent-line bg-accent-soft hover:bg-accent-soft/70" : "border-rule hover:bg-surface",
      )}
    >
      <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", primary ? "bg-accent text-white" : "bg-surface-2 text-ink-2")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold text-ink">{title}</span>
        <span className="block text-[14px] text-muted">{text}</span>
      </span>
    </button>
  );
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Nouveau" width="sm">
      <div className="flex flex-col gap-3 p-4 pb-6 md:p-5">
        <Item primary icon={<ClipboardList />} title="Nouvelle commande" text="Pour un client existant ou nouveau" onClick={() => go(spec("order-form"))} />
        <Item icon={<Banknote />} title="Encaisser un paiement" text="Le client paie une commande ou sa dette" onClick={() => go(spec("pay"))} />
        <Item icon={<UserPlus />} title="Nouveau client" text="Nom, téléphone, adresse" onClick={() => go(spec("client-form"))} />
      </div>
    </Drawer>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChartColumn,
  CircleAlert,
  ClipboardList,
  House,
  LogOut,
  Menu as MenuIcon,
  Package,
  Plus,
  Receipt,
  Route,
  Search,
  Settings,
  Store,
  Wallet,
  CalendarPlus,
  Undo2,
  Banknote,
} from "lucide-react";
import { Button, Kbd, cn } from "@/components/ui/core";
import { Drawer, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { logout } from "@/server/auth-actions";
import { date as fmtDate, money, qty } from "@/lib/format";
import { labelOf, PAYMENT_METHODS } from "@/lib/labels";
import { spec, useApp } from "./provider";
import { CommandPalette } from "./command-palette";

export type AlertData = {
  count: number;
  overdue: { id: number; number: string; clientName: string; balance: number; days: number }[];
  dueSoon: { id: number; number: string; clientName: string; balance: number; dueDate: string }[];
  cheques: { id: number; clientName: string; amount: number; method: string; reference: string | null; dueDate: string }[];
  lowStock: { id: number; name: string; stock: number; unitsPerCarton: number }[];
};

type NavItem = { href: string; label: string; icon: React.ReactNode; badge?: number };

export function Shell({ alerts, children }: { alerts: AlertData; children: React.ReactNode }) {
  const pathname = usePathname();
  const { open } = useApp();
  const [palette, setPalette] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const [newOpen, setNewOpen] = React.useState(false);
  const [newOpenMobile, setNewOpenMobile] = React.useState(false);

  React.useEffect(() => setMore(false), [pathname]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        if (window.matchMedia("(min-width: 768px)").matches) setNewOpen(true);
        else setNewOpenMobile(true);
      } else if (e.key === "/") {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const overdueCount = alerts.overdue.length;
  const main: NavItem[] = [
    { href: "/", label: "Accueil", icon: <House /> },
    { href: "/commandes", label: "Commandes", icon: <ClipboardList /> },
    { href: "/clients", label: "Clients", icon: <Store /> },
    { href: "/encaissements", label: "Encaissements", icon: <Wallet />, badge: alerts.cheques.length || undefined },
    { href: "/creances", label: "Créances", icon: <CircleAlert />, badge: overdueCount || undefined },
  ];
  const secondary: NavItem[] = [
    { href: "/tournees", label: "Tournées", icon: <Route /> },
    { href: "/produits", label: "Produits & stock", icon: <Package />, badge: alerts.lowStock.length || undefined },
    { href: "/depenses", label: "Dépenses", icon: <Receipt /> },
    { href: "/statistiques", label: "Statistiques", icon: <ChartColumn /> },
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const NavLink = ({ item }: { item: NavItem }) => (
    <Link
      href={item.href}
      prefetch
      aria-current={isActive(item.href) ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-3 rounded-sm px-2.5 text-sm font-medium transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0",
        isActive(item.href) ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface hover:text-ink",
      )}
    >
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {item.badge ? (
        <span className={cn("tnum flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold", item.href === "/creances" ? "bg-debt text-white" : "bg-surface-2 text-ink-2")}>
          {item.badge}
        </span>
      ) : null}
    </Link>
  );

  return (
    <div className="min-h-dvh md:pl-[240px]">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-rule bg-bg md:flex">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/" className="text-[19px] font-bold tracking-[-0.02em] text-ink">
            qehba
          </Link>
          <AlertsBell alerts={alerts} />
        </div>
        <div className="flex flex-col gap-2 px-3 pb-3">
          <NewMenu open={newOpen} onOpenChange={setNewOpen}>
            <Button variant="primary" className="w-full justify-between">
              <span className="flex items-center gap-2">
                <Plus /> Nouveau
              </span>
              <kbd className="rounded-[4px] bg-white/15 px-1.5 text-[11px] font-medium">N</kbd>
            </Button>
          </NewMenu>
          <button
            type="button"
            onClick={() => setPalette(true)}
            className="flex h-9 items-center gap-2 rounded-sm border border-rule-strong px-2.5 text-left text-sm text-muted hover:bg-surface hover:text-ink"
          >
            <Search className="size-4" />
            <span className="flex-1">Rechercher</span>
            <Kbd>Ctrl K</Kbd>
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pt-1" aria-label="Navigation principale">
          {main.map((i) => (
            <NavLink key={i.href} item={i} />
          ))}
          <div className="mx-2.5 my-2.5 h-px bg-rule" />
          {secondary.map((i) => (
            <NavLink key={i.href} item={i} />
          ))}
        </nav>
        <div className="flex flex-col gap-0.5 border-t border-rule p-3">
          <NavLink item={{ href: "/parametres", label: "Paramètres", icon: <Settings /> }} />
          <form action={logout}>
            <button type="submit" className="flex h-9 w-full items-center gap-3 rounded-sm px-2.5 text-sm font-medium text-ink-2 hover:bg-surface hover:text-ink [&_svg]:size-[18px]">
              <LogOut /> Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="pt-safe sticky top-0 z-30 flex h-[calc(52px+env(safe-area-inset-top))] items-center justify-between border-b border-rule bg-bg px-4 md:hidden">
        <Link href="/" className="text-[18px] font-bold tracking-[-0.02em]">
          qehba
        </Link>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Rechercher" onClick={() => setPalette(true)}>
            <Search className="!size-5" />
          </Button>
          <AlertsBell alerts={alerts} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 md:px-8 md:pb-10 md:pt-7">{children}</main>

      {/* Mobile bottom bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-bg md:hidden" aria-label="Navigation">
        <div className="grid h-[60px] grid-cols-5">
          <BottomLink href="/" label="Accueil" icon={<House />} active={isActive("/")} />
          <BottomLink href="/commandes" label="Commandes" icon={<ClipboardList />} active={isActive("/commandes")} />
          <div className="flex items-center justify-center">
            <NewMenu open={newOpenMobile} onOpenChange={setNewOpenMobile} side="top" align="center">
              <button type="button" aria-label="Nouveau" className="flex size-12 items-center justify-center rounded-full bg-accent text-white active:bg-accent-hover">
                <Plus className="size-6" />
              </button>
            </NewMenu>
          </div>
          <BottomLink href="/clients" label="Clients" icon={<Store />} active={isActive("/clients")} />
          <button
            type="button"
            onClick={() => setMore(true)}
            className={cn("relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium [&_svg]:size-[22px]", more ? "text-accent" : "text-muted")}
          >
            <MenuIcon />
            Plus
            {overdueCount ? <span className="absolute right-[calc(50%-18px)] top-2 size-2 rounded-full bg-debt" /> : null}
          </button>
        </div>
      </nav>

      <Drawer open={more} onOpenChange={setMore} title="Menu" width="sm">
        <div className="grid grid-cols-2 gap-2 p-4">
          {([...main.slice(3), ...secondary, { href: "/parametres", label: "Paramètres", icon: <Settings /> }] as NavItem[]).map((i) => (
            <Link
              key={i.href}
              href={i.href}
              className={cn(
                "relative flex h-[72px] flex-col justify-between rounded-md border p-3 text-sm font-medium [&_svg]:size-5",
                isActive(i.href) ? "border-accent-line bg-accent-soft text-accent" : "border-rule text-ink active:bg-surface",
              )}
            >
              {i.icon}
              {i.label}
              {i.badge ? (
                <span className={cn("tnum absolute right-3 top-3 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold", i.href === "/creances" ? "bg-debt text-white" : "bg-surface-2")}>
                  {i.badge}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
        <div className="px-4 pb-6">
          <form action={logout}>
            <Button type="submit" variant="ghost" className="w-full justify-start">
              <LogOut /> Se déconnecter
            </Button>
          </form>
        </div>
      </Drawer>

      <CommandPalette open={palette} onOpenChange={setPalette} onNew={(s) => open(s)} />
    </div>
  );
}

function BottomLink({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium [&_svg]:size-[22px]", active ? "text-accent" : "text-muted")}
    >
      {icon}
      {label}
    </Link>
  );
}

export function NewMenu({
  children,
  open: isOpen,
  onOpenChange,
  side,
  align = "start",
}: {
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
}) {
  const { open } = useApp();
  return (
    <Menu open={isOpen} onOpenChange={onOpenChange}>
      <MenuTrigger asChild>{children}</MenuTrigger>
      <MenuContent side={side} align={align} className="w-[240px]">
        <MenuItem icon={<ClipboardList />} onSelect={() => open(spec("order-form"))}>
          Commande
        </MenuItem>
        <MenuItem icon={<Banknote />} onSelect={() => open(spec("payment-form"))}>
          Versement
        </MenuItem>
        <MenuItem icon={<Store />} onSelect={() => open(spec("client-form"))}>
          Client
        </MenuItem>
        <MenuItem icon={<CalendarPlus />} onSelect={() => open(spec("visit-form"))}>
          Visite
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Undo2 />} onSelect={() => open(spec("credit-form"))}>
          Avoir (retour)
        </MenuItem>
        <MenuItem icon={<Receipt />} onSelect={() => open(spec("expense-form"))}>
          Dépense
        </MenuItem>
        <MenuItem icon={<Package />} onSelect={() => open(spec("product-form"))}>
          Produit
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function AlertsBell({ alerts }: { alerts: AlertData }) {
  const { open } = useApp();
  const [isOpen, setOpen] = React.useState(false);
  const go = (s: string) => {
    setOpen(false);
    open(s);
  };
  const Section = ({ title, children, count }: { title: string; children: React.ReactNode; count: number }) =>
    count ? (
      <div className="border-b border-rule py-2 last:border-0">
        <p className="px-3 pb-1 text-[12px] font-medium text-faint">
          {title} <span className="tnum">({count})</span>
        </p>
        {children}
      </div>
    ) : null;
  const Row = ({ onClick, left, sub, right }: { onClick: () => void; left: React.ReactNode; sub: React.ReactNode; right: React.ReactNode }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-surface">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-ink">{left}</span>
        <span className="block truncate text-[12px] text-muted">{sub}</span>
      </span>
      <span className="shrink-0 text-[13px]">{right}</span>
    </button>
  );
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Alertes (${alerts.count})`} className="relative flex size-10 items-center justify-center rounded-sm text-ink-2 hover:bg-surface hover:text-ink md:size-9">
          <Bell className="size-5 md:size-[18px]" />
          {alerts.count ? (
            <span className="tnum absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-debt px-1 text-[10px] font-semibold text-white">
              {alerts.count > 99 ? "99+" : alerts.count}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-rule px-3 py-2.5">
          <p className="text-sm font-semibold">À surveiller</p>
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {alerts.count === 0 ? <p className="px-3 py-8 text-center text-sm text-muted">Rien en retard, rien à échéance cette semaine.</p> : null}
          <Section title="Paiements en retard" count={alerts.overdue.length}>
            {alerts.overdue.map((o) => (
              <Row key={o.id} onClick={() => go(spec("order", o.id))} left={o.clientName} sub={`${o.number}, en retard de ${o.days} j`} right={<span className="tnum font-semibold text-debt">{money(o.balance)}</span>} />
            ))}
          </Section>
          <Section title="Chèques et traites à encaisser" count={alerts.cheques.length}>
            {alerts.cheques.map((p) => (
              <Row key={p.id} onClick={() => go(spec("payment-form", p.id))} left={p.clientName} sub={`${labelOf(PAYMENT_METHODS, p.method)}${p.reference ? ` n° ${p.reference}` : ""}, échéance ${fmtDate(p.dueDate)}`} right={<span className="tnum font-medium text-due">{money(p.amount)}</span>} />
            ))}
          </Section>
          <Section title="Échéances dans les 7 jours" count={alerts.dueSoon.length}>
            {alerts.dueSoon.map((o) => (
              <Row key={o.id} onClick={() => go(spec("order", o.id))} left={o.clientName} sub={`${o.number}, échéance ${fmtDate(o.dueDate)}`} right={<span className="tnum font-medium">{money(o.balance)}</span>} />
            ))}
          </Section>
          <Section title="Stock bas" count={alerts.lowStock.length}>
            {alerts.lowStock.map((p) => (
              <Row key={p.id} onClick={() => go(spec("product", p.id))} left={p.name} sub="Sous le seuil d'alerte" right={<span className="tnum font-medium text-due">{qty(p.stock, p.unitsPerCarton)}</span>} />
            ))}
          </Section>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-6">
      <div className="min-w-0">
        <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink md:text-[28px]">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

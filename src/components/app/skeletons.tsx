"use client";

import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/core";

/** Placeholder shaped like the page being opened, shown while data loads. */
export function RouteSkeleton() {
  const p = usePathname();
  if (p === "/") return <HomeSkeleton />;
  if (p.startsWith("/commandes")) return <ListSkeleton tabs />;
  if (/^\/clients\/\d+/.test(p)) return <ClientSkeleton />;
  if (p.startsWith("/clients")) return <ListSkeleton />;
  if (p.startsWith("/statistiques")) return <StatsSkeleton />;
  return <SettingsSkeleton />;
}

function Header({ actions = true }: { actions?: boolean }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-3 md:mb-7">
      <div>
        <Skeleton className="h-8 w-44 md:h-9" />
        <Skeleton className="mt-2 h-4 w-60" />
      </div>
      {actions ? <Skeleton className="hidden h-9 w-36 md:block" /> : null}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <Header actions={false} />
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-rule p-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-3 h-9 w-52" />
          <div className="mt-6 grid grid-cols-2 gap-4">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[120px] rounded-xl" />
          <Skeleton className="h-[120px] rounded-xl" />
          <Skeleton className="col-span-2 h-14 rounded-xl" />
        </div>
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Rows n={5} />
        <Rows n={5} />
      </div>
    </div>
  );
}

function Rows({ n }: { n: number }) {
  return (
    <div>
      <Skeleton className="mb-3 h-5 w-40" />
      <div className="divide-y divide-rule rounded-lg border border-rule">
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <div className="flex-1">
              <Skeleton className="h-4" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListSkeleton({ tabs }: { tabs?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <Header />
      {tabs ? (
        <div className="mb-4 flex gap-2">
          {[96, 150, 80, 70].map((w) => (
            <Skeleton key={w} className="h-10 rounded-full md:h-9" style={{ width: w }} />
          ))}
        </div>
      ) : null}
      <div className="mb-4 flex gap-2">
        <Skeleton className="h-11 flex-1 md:h-9 md:max-w-sm" />
        <Skeleton className="hidden h-9 w-56 md:block" />
      </div>
      <Skeleton className="mb-4 h-[76px] rounded-lg" />
      <div className="divide-y divide-rule rounded-lg border border-rule">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4">
            <div className="flex-1">
              <Skeleton className="h-4" style={{ width: `${48 - ((i * 11) % 20)}%` }} />
              <Skeleton className="mt-2 h-3 w-32" />
            </div>
            <Skeleton className="hidden h-4 w-20 md:block" />
            <Skeleton className="h-5 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ClientSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <Skeleton className="mb-3 h-5 w-20" />
      <Header />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Skeleton className="h-[92px] rounded-lg" />
        <Skeleton className="h-[92px] rounded-lg" />
        <Skeleton className="col-span-2 h-[92px] rounded-lg md:col-span-1" />
      </div>
      <Rows n={6} />
    </div>
  );
}

export function StatsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <Header />
      <Skeleton className="mb-5 h-11 w-full rounded-md md:h-9 md:w-72" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[100px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="mt-5 h-[300px] rounded-lg" />
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Skeleton className="h-[220px] rounded-lg" />
        <Skeleton className="h-[220px] rounded-lg" />
      </div>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <Header actions={false} />
      <div className="flex max-w-2xl flex-col gap-4">
        <Skeleton className="h-[240px] rounded-lg" />
        <Skeleton className="h-[120px] rounded-lg" />
      </div>
    </div>
  );
}

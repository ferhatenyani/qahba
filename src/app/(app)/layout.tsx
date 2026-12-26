import { Suspense } from "react";
import { requireAuth } from "@/lib/auth";
import { loadData } from "@/server/data";
import { DataProvider, SheetProvider } from "@/components/app/provider";
import { Shell } from "@/components/app/shell";
import { RouteSkeleton } from "@/components/app/skeletons";
import { SheetHost } from "@/components/sheets/host";
import { Toaster } from "@/components/ui/toast";
import { ConfirmHost } from "@/components/ui/confirm";
import { TooltipProvider } from "@/components/ui/core";
import { SwRegister } from "@/components/app/sw-register";

export const dynamic = "force-dynamic";

/**
 * The navigation shows right away; the data streams in behind a skeleton.
 * Pages only read that data, so moving between them needs no new request.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return (
    <SheetProvider>
      <TooltipProvider>
        <Shell>
          <Suspense fallback={<RouteSkeleton />}>
            <DataGate>{children}</DataGate>
          </Suspense>
        </Shell>
        <Toaster />
        <ConfirmHost />
        <SwRegister />
      </TooltipProvider>
    </SheetProvider>
  );
}

async function DataGate({ children }: { children: React.ReactNode }) {
  const data = await loadData();
  return (
    <DataProvider data={data}>
      {children}
      <SheetHost />
    </DataProvider>
  );
}

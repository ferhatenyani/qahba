import { Suspense } from "react";
import { requireAuth } from "@/lib/auth";
import { getLookups } from "@/server/actions";
import { getAlerts } from "@/server/data";
import { AppProvider } from "@/components/app/provider";
import { Shell } from "@/components/app/shell";
import { DrawerHost } from "@/components/drawers/host";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/core";
import { AutoLock } from "@/components/app/lock";
import { SwRegister } from "@/components/app/sw-register";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  const [lookups, alerts] = await Promise.all([getLookups(), getAlerts()]);
  const alertData = {
    count: alerts.count,
    overdue: alerts.overdueOrders.slice(0, 20).map((o) => ({ id: o.id, number: o.number, clientName: o.clientName, balance: o.balance, days: o.overdueDays })),
    dueSoon: alerts.dueSoonOrders.slice(0, 20).map((o) => ({ id: o.id, number: o.number, clientName: o.clientName, balance: o.balance, dueDate: o.dueDate! })),
    cheques: alerts.cheques.slice(0, 20).map((p) => ({ id: p.id, clientName: p.clientName, amount: p.amount, method: p.method, reference: p.reference, dueDate: p.dueDate! })),
    lowStock: alerts.lowStock.slice(0, 20).map((p) => ({ id: p.id, name: p.name, stock: p.stock, unitsPerCarton: p.unitsPerCarton })),
  };
  return (
    <Suspense>
      <AppProvider lookups={lookups}>
        <TooltipProvider>
          <Shell alerts={alertData}>{children}</Shell>
          <DrawerHost />
          <Toaster />
          <AutoLock minutes={lookups.settings.autoLockMinutes} enabled={lookups.settings.hasPin} />
          <SwRegister />
        </TooltipProvider>
      </AppProvider>
    </Suspense>
  );
}

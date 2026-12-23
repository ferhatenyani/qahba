"use client";

import * as React from "react";
import { parseSpec, useApp, type DrawerSpec } from "@/components/app/provider";
import { ClientDrawer } from "./client-drawer";
import { OrderDrawer } from "./order-drawer";
import { ProductDrawer } from "./product-drawer";
import { ClientForm } from "@/components/forms/client-form";
import { OrderForm } from "@/components/forms/order-form";
import { PaymentForm } from "@/components/forms/payment-form";
import { CreditForm } from "@/components/forms/credit-form";
import { ProductForm } from "@/components/forms/product-form";
import { ExpenseForm } from "@/components/forms/expense-form";
import { VisitForm } from "@/components/forms/visit-form";

export type DrawerProps = { spec: DrawerSpec; open: boolean; onClose: () => void };

const REGISTRY: Record<string, React.ComponentType<DrawerProps>> = {
  client: ClientDrawer,
  "client-form": ClientForm,
  order: OrderDrawer,
  "order-form": OrderForm,
  product: ProductDrawer,
  "product-form": ProductForm,
  "payment-form": PaymentForm,
  "credit-form": CreditForm,
  "expense-form": ExpenseForm,
  "visit-form": VisitForm,
};

export function DrawerHost() {
  const { stack, closing, close } = useApp();
  return (
    <>
      {stack.map((s, i) => {
        const sp = parseSpec(s);
        const C = REGISTRY[sp.kind];
        if (!C) return null;
        return <C key={`${i}:${s}`} spec={sp} open={closing !== i} onClose={close} />;
      })}
    </>
  );
}

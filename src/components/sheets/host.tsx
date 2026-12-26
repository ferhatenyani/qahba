"use client";

import { parseSpec, useSheets, type SheetSpec } from "@/components/app/provider";
import { ClientForm } from "./client-form";
import { OrderForm } from "./order-form";
import { OrderSheet } from "./order-sheet";
import { PayForm, PaymentForm } from "./payment-forms";

export type SheetProps = { spec: SheetSpec; open: boolean; onClose: () => void };

/** Renders the sheets listed in ?d=, bottom to top. */
export function SheetHost() {
  const { stack, closing, close } = useSheets();
  return (
    <>
      {stack.map((s, i) => {
        const sp = parseSpec(s);
        const props: SheetProps = { spec: sp, open: closing !== i, onClose: close };
        const key = `${i}:${s}`;
        switch (sp.kind) {
          case "order":
            return <OrderSheet key={key} {...props} />;
          case "order-form":
            return <OrderForm key={key} {...props} />;
          case "payment-form":
            return <PaymentForm key={key} {...props} />;
          case "pay":
            return <PayForm key={key} {...props} />;
          case "client-form":
            return <ClientForm key={key} {...props} />;
          default:
            return null;
        }
      })}
    </>
  );
}

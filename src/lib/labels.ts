import type { PayStatus } from "./ledger.ts";

export type Tone = "neutral" | "debt" | "paid" | "due" | "accent";

export const PAY_STATUS: Record<PayStatus, { label: string; tone: Tone }> = {
  payee: { label: "Payée", tone: "paid" },
  partielle: { label: "Payée en partie", tone: "due" },
  impayee: { label: "Non payée", tone: "neutral" },
  ancienne: { label: "Ancienne créance", tone: "debt" },
};

export const PAYMENT_METHODS = [
  { value: "especes", label: "Espèces" },
  { value: "cheque", label: "Chèque" },
  { value: "virement", label: "Virement" },
  { value: "autre", label: "Autre" },
];

const LEGACY_METHODS: Record<string, string> = { traite: "Traite", avoir: "Avoir (retour)" };

export function methodLabel(v: string) {
  return PAYMENT_METHODS.find((m) => m.value === v)?.label ?? LEGACY_METHODS[v] ?? v;
}

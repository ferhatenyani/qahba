export type Tone = "neutral" | "debt" | "paid" | "due" | "accent";

export const ORDER_STATUS = [
  { value: "a_livrer", label: "À livrer", tone: "due" as Tone },
  { value: "partielle", label: "Livrée en partie", tone: "due" as Tone },
  { value: "livree", label: "Livrée", tone: "neutral" as Tone },
  { value: "annulee", label: "Annulée", tone: "neutral" as Tone },
];

export const PAY_STATE = [
  { value: "payee", label: "Payée", tone: "paid" as Tone },
  { value: "partielle", label: "Partielle", tone: "due" as Tone },
  { value: "impayee", label: "Impayée", tone: "debt" as Tone },
  { value: "en_retard", label: "En retard", tone: "debt" as Tone },
  { value: "annulee", label: "Annulée", tone: "neutral" as Tone },
];

export const PAYMENT_METHODS = [
  { value: "especes", label: "Espèces" },
  { value: "cheque", label: "Chèque" },
  { value: "traite", label: "Traite" },
  { value: "virement", label: "Virement" },
];

export const PAYMENT_STATUS = [
  { value: "encaisse", label: "Encaissé", tone: "paid" as Tone },
  { value: "en_attente", label: "À encaisser", tone: "due" as Tone },
  { value: "rejete", label: "Rejeté", tone: "debt" as Tone },
];

export const VISIT_STATUS = [
  { value: "prevue", label: "Prévue", tone: "accent" as Tone },
  { value: "faite", label: "Faite", tone: "paid" as Tone },
  { value: "annulee", label: "Annulée", tone: "neutral" as Tone },
];

export const EXPENSE_CATEGORIES = [
  "Carburant",
  "Péage & parking",
  "Repas",
  "Téléphone",
  "Entretien véhicule",
  "Échantillons",
  "Fournitures",
  "Autre",
];

export const WILAYAS = [
  "Adrar", "Chlef", "Laghouat", "Oum El Bouaghi", "Batna", "Béjaïa", "Biskra", "Béchar", "Blida", "Bouira",
  "Tamanrasset", "Tébessa", "Tlemcen", "Tiaret", "Tizi Ouzou", "Alger", "Djelfa", "Jijel", "Sétif", "Saïda",
  "Skikda", "Sidi Bel Abbès", "Annaba", "Guelma", "Constantine", "Médéa", "Mostaganem", "M'Sila", "Mascara",
  "Ouargla", "Oran", "El Bayadh", "Illizi", "Bordj Bou Arréridj", "Boumerdès", "El Tarf", "Tindouf", "Tissemsilt",
  "El Oued", "Khenchela", "Souk Ahras", "Tipaza", "Mila", "Aïn Defla", "Naâma", "Aïn Témouchent", "Ghardaïa",
  "Relizane", "Timimoun", "Bordj Badji Mokhtar", "Ouled Djellal", "Béni Abbès", "In Salah", "In Guezzam",
  "Touggourt", "Djanet", "El M'Ghair", "El Meniaa",
];

export function labelOf(list: { value: string; label: string }[], v: string | null | undefined) {
  return list.find((x) => x.value === v)?.label ?? v ?? "";
}

export function toneOf(list: { value: string; tone?: Tone }[], v: string | null | undefined): Tone {
  return list.find((x) => x.value === v)?.tone ?? "neutral";
}

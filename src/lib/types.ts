import type { OrderStatus, PaymentMethod, PaymentStatus, VisitStatus, CreditLine, FieldType } from "@/db/schema";

export type Custom = Record<string, unknown>;
export type PayState = "payee" | "partielle" | "impayee" | "en_retard" | "annulee";

export type ClientRow = {
  id: number;
  name: string;
  chain: string | null;
  city: string | null;
  wilaya: string | null;
  address: string | null;
  mapsUrl: string | null;
  phone: string | null;
  email: string | null;
  tags: string[];
  creditLimit: number | null;
  paymentTermsDays: number | null;
  discountPct: number;
  notes: string | null;
  custom: Custom;
  createdAt: string;
  // computed
  ordered: number;
  paid: number;
  credited: number;
  balance: number;
  overdue: number;
  pendingCheques: number;
  orderCount: number;
  lastOrderDate: string | null;
  lastVisitDate: string | null;
  nextVisitDate: string | null;
  maxOverdueDays: number;
  overLimit: boolean;
};

export type OrderItemRow = {
  id: number;
  productId: number | null;
  productName: string;
  unitsPerCarton: number;
  units: number;
  unitPrice: number;
  discountPct: number;
  lineTotal: number;
};

export type OrderRow = {
  id: number;
  number: string;
  clientId: number;
  clientName: string;
  clientCity: string | null;
  date: string;
  dueDate: string | null;
  status: OrderStatus;
  deliveryNumber: string | null;
  deliveredAt: string | null;
  discountPct: number;
  total: number;
  notes: string | null;
  custom: Custom;
  // computed
  paid: number;
  credited: number;
  balance: number;
  payState: PayState;
  overdueDays: number;
  itemCount: number;
  units: number;
  commission: number;
};

export type PaymentRow = {
  id: number;
  clientId: number;
  clientName: string;
  orderId: number | null;
  orderNumber: string | null;
  date: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  bank: string | null;
  dueDate: string | null;
  notes: string | null;
  custom: Custom;
};

export type CreditRow = {
  id: number;
  number: string;
  clientId: number;
  clientName: string;
  orderId: number | null;
  orderNumber: string | null;
  date: string;
  reason: string | null;
  lines: CreditLine[];
  restock: boolean;
  amount: number;
};

export type ProductRow = {
  id: number;
  ref: string | null;
  name: string;
  category: string | null;
  unitLabel: string | null;
  unitsPerCarton: number;
  unitPrice: number;
  cartonPrice: number;
  costPrice: number | null;
  commissionRate: number | null;
  lowStockUnits: number;
  active: boolean;
  custom: Custom;
  // computed
  stock: number;
  low: boolean;
  soldUnits30: number;
  sales30: number;
};

export type ExpenseRow = {
  id: number;
  date: string;
  category: string;
  amount: number;
  description: string | null;
  custom: Custom;
  attachments: number;
};

export type VisitRow = {
  id: number;
  clientId: number;
  clientName: string;
  clientCity: string | null;
  clientWilaya: string | null;
  clientBalance: number;
  date: string;
  status: VisitStatus;
  notes: string | null;
};

export type FieldDef = {
  id: number;
  entity: string;
  key: string;
  label: string;
  type: FieldType;
  options: string[];
  position: number;
};

export type Company = {
  name: string;
  owner: string;
  phone: string;
  email: string;
  address: string;
  rc: string;
  nif: string;
};

export type AppSettings = {
  company: Company;
  defaultTermsDays: number;
  defaultCommission: number;
  autoLockMinutes: number;
  hasPin: boolean;
};

export type Option = { value: string; label: string };

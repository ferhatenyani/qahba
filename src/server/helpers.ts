import "server-only";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireAuth } from "@/lib/auth";

export async function ctx() {
  await requireAuth();
  return getDb();
}

/** Re-renders the layout, which reloads all data for every page. */
export function refresh() {
  revalidatePath("/", "layout");
}

/** CMD-2026-0001 style sequence stored in settings. */
export async function nextNumber(prefix: string, year = new Date().getFullYear()) {
  const db = await getDb();
  const key = `seq:${prefix}:${year}`;
  const [row] = await db.select().from(s.settings).where(eq(s.settings.key, key));
  const n = Number(row?.value ?? 0) + 1;
  await db
    .insert(s.settings)
    .values({ key, value: n })
    .onConflictDoUpdate({ target: s.settings.key, set: { value: n } });
  return `${prefix}-${year}-${String(n).padStart(4, "0")}`;
}

export function clean(v: unknown): string | null {
  if (v == null) return null;
  const t = String(v).trim();
  return t === "" ? null : t;
}

export function toAmount(v: unknown): number | null {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(/[\s  ]/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function isISODate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

export type Result<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

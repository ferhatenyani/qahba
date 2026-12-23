"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { checkCredentials, hashSecret, verifySecret } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/session";
import { getDb, schema as s } from "@/db";
import { ctx, refresh } from "./helpers";
import { getRawSettings } from "./data";

// Best-effort brute-force protection (per server instance).
const attempts = new Map<string, { n: number; until: number }>();

export async function login(_: unknown, form: FormData): Promise<{ error?: string; username?: string }> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.until > now) {
    const sec = Math.ceil((a.until - now) / 1000);
    return { error: `Trop de tentatives. Réessayez dans ${sec} s.`, username: String(form.get("username") ?? "") };
  }

  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  await new Promise((r) => setTimeout(r, 350)); // slows down guessing

  if (!checkCredentials(username, password)) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? now + Math.min(15 * 60_000, 30_000 * 2 ** (n - 5)) : 0 });
    return { error: "Identifiant ou mot de passe incorrect.", username };
  }
  attempts.delete(ip);

  const token = await signSession(username);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  const next = String(form.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

/* ---------- PIN lock ---------- */

export async function setPin(pin: string | null) {
  const db = await ctx();
  if (pin !== null && !/^\d{4,6}$/.test(pin)) return { ok: false as const, error: "Le code doit faire 4 à 6 chiffres." };
  if (pin === null) {
    await db.delete(s.settings).where(eq(s.settings.key, "pinHash"));
  } else {
    const value = hashSecret(pin);
    await db.insert(s.settings).values({ key: "pinHash", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
  }
  refresh();
  return { ok: true as const };
}

export async function verifyPin(pin: string) {
  await ctx();
  const st = await getRawSettings();
  await new Promise((r) => setTimeout(r, 250));
  return { ok: verifySecret(pin, st.pinHash) };
}

export async function unlockWithPassword(password: string) {
  await ctx();
  await new Promise((r) => setTimeout(r, 350));
  return { ok: checkCredentials(process.env.AUTH_USERNAME ?? "admin", password) };
}

export async function ensureDb() {
  await getDb();
}

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
import { SESSION_COOKIE, verifySession } from "./session";

/** Hash format: scrypt:<saltHex>:<hashHex> — no "$" so it is safe in .env files. */
export function hashSecret(plain: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(plain, salt, 32);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifySecret(plain: string, stored: string | undefined | null) {
  if (!stored) return false;
  const [kind, saltHex, hashHex] = stored.split(":");
  if (kind !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(plain, Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function checkCredentials(username: string, password: string) {
  const user = process.env.AUTH_USERNAME ?? "admin";
  const hash = process.env.AUTH_PASSWORD_HASH;
  if (!hash) {
    // Dev fallback only: admin / admin
    if (process.env.NODE_ENV === "production") return false;
    return username === user && password === "admin";
  }
  return username === user && verifySecret(password, hash);
}

export async function getSession() {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** Use at the top of every server action and protected page. */
export async function requireAuth() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

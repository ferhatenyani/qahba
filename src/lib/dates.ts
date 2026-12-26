/**
 * Calendar dates as "YYYY-MM-DD" strings. No time zones involved except for "today",
 * which is computed in Algeria's time zone so the server (UTC) and the phone agree.
 */

export const TZ = "Africa/Algiers";

const isoFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export function todayISO(now: Date = new Date()) {
  return isoFmt.format(now);
}

export function toISO(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(iso: string, days: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Same day n months later, clamped to the month's last day (31 mars − 1 mois = 28/29 févr.). */
export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, last));
  return toISO(target);
}

export function daysBetween(fromISO: string, toISOStr: string) {
  return Math.round((parseISO(toISOStr).getTime() - parseISO(fromISO).getTime()) / 86400000);
}

export function startOfWeek(iso: string) {
  const d = parseISO(iso);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dow);
  return toISO(d);
}

export function startOfMonth(iso: string) {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: string) {
  const d = parseISO(startOfMonth(iso));
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function startOfYear(iso: string) {
  return `${iso.slice(0, 4)}-01-01`;
}

export function endOfYear(iso: string) {
  return `${iso.slice(0, 4)}-12-31`;
}

export function inRange(iso: string, from: string | null, to: string | null) {
  const d = iso.slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
}

export function minISO(a: string, b: string) {
  return a < b ? a : b;
}

export function maxISO(a: string, b: string) {
  return a > b ? a : b;
}

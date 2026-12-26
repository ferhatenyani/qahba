import { daysBetween, parseISO, todayISO } from "./dates.ts";

export { addDays, addMonths, daysBetween, parseISO, toISO, todayISO } from "./dates.ts";
export { round2 } from "./ledger.ts";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "12 400 DA". Decimals only when needed. */
export function money(v: number | null | undefined, opts: { unit?: boolean } = {}) {
  const n = Math.round(Number(v ?? 0) * 100) / 100;
  const s = Number.isInteger(n) ? nf0.format(n) : nf2.format(n);
  return opts.unit === false ? s : `${s} DA`;
}

/** "1,2 M DA", "350 k DA": for chart axes. */
export function moneyShort(v: number) {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(v / 1_000_000)} M`;
  if (a >= 10_000) return `${nf0.format(Math.round(v / 1000))} k`;
  return nf0.format(v);
}

export function num(v: number | null | undefined) {
  return nf0.format(Number(v ?? 0));
}

export function pct(v: number) {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(v)} %`;
}

const dfShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dfShortNoYear = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const dfNum = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const dfDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const dfMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const dfMonthShort = new Intl.DateTimeFormat("fr-FR", { month: "short" });
const dfTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Algiers" });

/** "3 déc. 2026" ("3 déc." in the current year with style "auto"). */
export function date(iso: string | null | undefined, style: "short" | "num" | "day" | "auto" = "auto") {
  if (!iso) return "";
  const d = parseISO(iso.slice(0, 10));
  if (style === "auto") return (iso.slice(0, 4) === todayISO().slice(0, 4) ? dfShortNoYear : dfShort).format(d);
  return (style === "num" ? dfNum : style === "day" ? dfDay : dfShort).format(d);
}

export function time(ts: string) {
  return dfTime.format(new Date(ts));
}

export function monthLabel(iso: string) {
  return capitalize(dfMonth.format(parseISO(iso.slice(0, 10))));
}

export function monthShort(iso: string) {
  return dfMonthShort.format(parseISO(iso.slice(0, 10))).replace(".", "");
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "aujourd'hui", "hier", "il y a 12 jours", "il y a 2 mois". */
export function ago(iso: string, today = todayISO()) {
  const d = daysBetween(iso, today);
  if (d <= 0) return d === 0 ? "aujourd'hui" : "à venir";
  if (d === 1) return "hier";
  if (d < 31) return `il y a ${d} jours`;
  const m = Math.floor(d / 30.44);
  if (m < 12) return `il y a ${m} mois`;
  const y = Math.floor(d / 365.25);
  return `il y a ${y} an${y > 1 ? "s" : ""}`;
}

/** Strip characters jsPDF's built-in fonts can't render (narrow no-break spaces from Intl). */
export function pdfSafe(s: string) {
  return s.replace(/[  ]/g, " ").replace(/[’]/g, "'").replace(/×/g, "x");
}

export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${num(n)} ${n > 1 ? many : one}`;
}

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12 400 DA — decimals only when needed. */
export function money(v: number | null | undefined, opts: { unit?: boolean; decimals?: boolean } = {}) {
  const n = Number(v ?? 0);
  const rounded = Math.round(n * 100) / 100;
  const s = opts.decimals || !Number.isInteger(rounded) ? nf2.format(rounded) : nf0.format(rounded);
  return opts.unit === false ? s : `${s} DA`;
}

export function num(v: number | null | undefined) {
  return nf0.format(Number(v ?? 0));
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function todayISO() {
  const d = new Date();
  return toISO(d);
}

export function toISO(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(iso: string, days: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function daysBetween(fromISO: string, toISOStr: string) {
  return Math.round((parseISO(toISOStr).getTime() - parseISO(fromISO).getTime()) / 86400000);
}

const dfShort = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
const dfNum = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const dfDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const dfMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const dfMonthShort = new Intl.DateTimeFormat("fr-FR", { month: "short" });

export function date(iso: string | null | undefined, style: "short" | "num" | "day" = "short") {
  if (!iso) return "";
  const d = parseISO(iso.slice(0, 10));
  return (style === "num" ? dfNum : style === "day" ? dfDay : dfShort).format(d);
}

export function monthLabel(ym: string) {
  const s = dfMonth.format(parseISO(`${ym}-01`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function monthShort(ym: string) {
  return dfMonthShort.format(parseISO(`${ym}-01`)).replace(".", "");
}

export function relativeDays(iso: string, today = todayISO()) {
  const d = daysBetween(today, iso);
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "demain";
  if (d === -1) return "hier";
  if (d > 0) return `dans ${d} j`;
  return `il y a ${-d} j`;
}

export function dateTime(ts: string | Date) {
  const d = typeof ts === "string" ? new Date(ts) : ts;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Cartons + units text: "12 ct + 3 u" */
export function qty(units: number, perCarton: number) {
  // Negative stock is shown in plain units: "−28 ct + 3 u" would be ambiguous.
  if (units < 0) return `−${num(Math.abs(units))} u`;
  if (!perCarton || perCarton <= 1) return `${num(units)} u`;
  const ct = Math.floor(units / perCarton);
  const rest = units % perCarton;
  if (ct && rest) return `${num(ct)} ct + ${rest} u`;
  if (ct) return `${num(ct)} ct`;
  return `${rest} u`;
}

/** Strip characters jsPDF's built-in fonts can't render (narrow no-break spaces from Intl). */
export function pdfSafe(s: string) {
  return s.replace(/[  ]/g, " ").replace(/[’]/g, "'");
}

export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

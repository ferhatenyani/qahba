"use client";

import * as React from "react";
import { cn } from "@/components/ui/core";
import { money, moneyShort, monthShort } from "@/lib/format";
import { parseISO } from "@/lib/dates";
import type { Bucket, Granularity } from "@/lib/stats";

/** Ordered vs collected per day / week / month. Validated pair: #2350d8 / #11804a (dataviz validator, light). */
const SERIES = [
  { key: "ordered", label: "Commandé", color: "var(--accent)" },
  { key: "collected", label: "Encaissé", color: "var(--paid)" },
] as const;

const WD = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

export function bucketLabel(b: Bucket, g: Granularity, long = false) {
  const d = parseISO(b.key);
  if (g === "month") return long ? `${monthShort(b.key)} ${d.getFullYear()}` : monthShort(b.key);
  if (g === "week") {
    const e = parseISO(b.to);
    return long ? `Semaine du ${parseISO(b.from).getDate()} ${monthShort(b.from)} au ${e.getDate()} ${monthShort(b.to)}` : `${d.getDate()} ${monthShort(b.key)}`;
  }
  return long ? `${WD[d.getDay()]} ${d.getDate()} ${monthShort(b.key)} ${d.getFullYear()}` : String(d.getDate());
}

function niceMax(v: number) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function BarChart({ data, granularity }: { data: Bucket[]; granularity: Granularity }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(0);
  const [active, setActive] = React.useState<number | null>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 240;
  const padL = 44;
  const padB = 24;
  const padT = 8;
  const plotW = Math.max(0, w - padL);
  const plotH = H - padB - padT;
  const max = niceMax(Math.max(...data.map((b) => Math.max(b.ordered, b.collected)), 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const slot = data.length ? plotW / data.length : 0;
  const barW = Math.max(2, Math.min(22, (slot - 6) / 2 - 1));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44))));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const a = active != null ? data[active] : null;

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-[13px] text-ink-2">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div ref={ref} className="relative" style={{ height: H }} onMouseLeave={() => setActive(null)}>
        {w > 0 ? (
          <svg width={w} height={H} role="img" aria-label="Commandé et encaissé par période" className="block overflow-visible">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={w} y1={y(t)} y2={y(t)} stroke="var(--rule)" strokeDasharray={t === 0 ? undefined : "2 4"} />
                <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" fill="var(--faint)" fontSize={11} className="tnum">
                  {moneyShort(t)}
                </text>
              </g>
            ))}
            {data.map((b, i) => {
              const cx = padL + slot * i + slot / 2;
              return (
                <g key={b.key}>
                  {active === i ? <rect x={padL + slot * i} y={padT} width={slot} height={plotH} fill="var(--surface)" /> : null}
                  {SERIES.map((s, k) => {
                    const v = b[s.key];
                    if (v <= 0) return null;
                    const h = Math.max(2, (v / max) * plotH);
                    const x = cx + (k === 0 ? -barW - 1 : 1);
                    const r = Math.min(4, barW / 2, h);
                    const top = padT + plotH - h;
                    // Rounded top, square base anchored to the baseline.
                    return (
                      <path
                        key={s.key}
                        fill={s.color}
                        d={`M${x},${padT + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${padT + plotH} Z`}
                      />
                    );
                  })}
                  {i % labelEvery === 0 ? (
                    <text x={cx} y={H - 6} textAnchor="middle" fill="var(--muted)" fontSize={11} className="tnum">
                      {bucketLabel(b, granularity)}
                    </text>
                  ) : null}
                  {/* Hit target: the whole slot, taller than the bars. */}
                  <rect x={padL + slot * i} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />
                </g>
              );
            })}
          </svg>
        ) : null}
        {a && active != null ? (
          <div
            className="pointer-events-none absolute top-0 z-10 w-max min-w-[180px] rounded-md bg-bg px-3 py-2.5 text-[13px] shadow-elev"
            style={{
              left: Math.min(Math.max(0, padL + slot * active + slot / 2 - 90), Math.max(0, w - 190)),
            }}
          >
            <p className="mb-1.5 font-semibold text-ink">{bucketLabel(a, granularity, true)}</p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-2">
                  <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="tnum font-semibold text-ink">{money(a[s.key])}</span>
              </p>
            ))}
            <p className="mt-1 text-[12px] text-muted">{a.orders} commande(s)</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ChartTable({ data, granularity }: { data: Bucket[]; granularity: Granularity }) {
  const rows = data.filter((b) => b.ordered || b.collected);
  return (
    <div className="max-h-[320px] overflow-auto rounded-md border border-rule">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface text-left text-[12px] text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Période</th>
            <th className="px-3 py-2 text-right font-medium">Commandes</th>
            <th className="px-3 py-2 text-right font-medium">Commandé</th>
            <th className="px-3 py-2 text-right font-medium">Encaissé</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {rows.map((b) => (
            <tr key={b.key}>
              <td className="px-3 py-2 text-ink-2">{bucketLabel(b, granularity, true)}</td>
              <td className="tnum px-3 py-2 text-right">{b.orders}</td>
              <td className="tnum px-3 py-2 text-right">{money(b.ordered)}</td>
              <td className={cn("tnum px-3 py-2 text-right", b.collected ? "text-paid" : "text-faint")}>{money(b.collected)}</td>
            </tr>
          ))}
          {!rows.length ? (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-muted">
                Aucune opération sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

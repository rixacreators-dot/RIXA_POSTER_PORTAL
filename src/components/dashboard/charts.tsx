"use client";

import * as React from "react";
import { cn } from "@/utils/cn";

/**
 * Lightweight single-series SVG/HTML charts (no chart library).
 * One hue (brand royal) — identity is carried by the card title, values by
 * text inks, every value reachable without hover via the table toggle.
 */

const SERIES = "var(--color-royal-600)";
const SERIES_HOVER = "var(--color-royal-500)";
const nf = new Intl.NumberFormat();

type Tip = { x: number; y: number; label: string; value: string } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-navy-950 px-2.5 py-1.5 text-xs text-white shadow-lg" style={{ left: tip.x, top: tip.y - 8 }}>
      <span className="block text-sm font-bold tabular-nums">{tip.value}</span>
      <span className="block text-[11px] text-slate-300">{tip.label}</span>
    </div>
  );
}

function TableToggle({ rows, head }: { rows: [string, number][]; head: [string, string] }) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer select-none font-semibold text-subtle hover:text-foreground">View as table</summary>
      <table className="mt-2 w-full text-left">
        <thead><tr className="text-subtle"><th className="py-1 font-semibold">{head[0]}</th><th className="py-1 text-right font-semibold">{head[1]}</th></tr></thead>
        <tbody>
          {rows.map(([k, v]) => <tr key={k} className="border-t border-border"><td className="py-1">{k}</td><td className="py-1 text-right tabular-nums">{nf.format(v)}</td></tr>)}
        </tbody>
      </table>
    </details>
  );
}

/** Vertical columns over time. Rounded data-end, square baseline, 2px gaps, recessive grid. */
export function ColumnChart({ data, valueLabel, height = 220 }: { data: { label: string; short: string; value: number }[]; valueLabel: string; height?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(600);
  const [tip, setTip] = React.useState<Tip>(null);
  const [hover, setHover] = React.useState<number | null>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = (() => {
    const pow = 10 ** Math.floor(Math.log10(max));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => max / s <= 4) ?? pow * 10;
    return Math.ceil(max / step) * step;
  })();
  const padL = 32;
  const padB = 22;
  const plotH = height - padB - 8;
  const plotW = Math.max(10, width - padL);
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.min(36, Math.max(4, slot - 2 - slot * 0.3));
  const ticks = [0, 0.5, 1].map((f) => f * nice);
  const y = (v: number) => 8 + plotH - (v / nice) * plotH;

  const show = (i: number) => {
    const d = data[i];
    setHover(i);
    setTip({ x: padL + slot * i + slot / 2, y: y(d.value), label: d.label, value: `${nf.format(d.value)} ${valueLabel}` });
  };
  const hide = () => {
    setHover(null);
    setTip(null);
  };

  return (
    <div>
      <div ref={ref} className="relative" onPointerLeave={hide}>
        <svg width={width} height={height} role="img" aria-label={`${valueLabel} per month`} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width} y1={y(t)} y2={y(t)} stroke="var(--color-border)" strokeWidth={1} />
              <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-subtle text-[10px] tabular-nums">{nf.format(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const h = Math.max(0, y(0) - y(d.value));
            const x = padL + slot * i + (slot - barW) / 2;
            const r = Math.min(4, barW / 2, h);
            const path = h > 0 ? `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z` : "";
            return (
              <g key={d.label}>
                {path && <path d={path} fill={hover === i ? SERIES_HOVER : SERIES} />}
                {(data.length <= 12 || i % 2 === 0) && (
                  <text x={padL + slot * i + slot / 2} y={height - 6} textAnchor="middle" className="fill-subtle text-[10px]">{d.short}</text>
                )}
                {/* hit target: the full column slot, focusable for keyboard readers */}
                <rect
                  x={padL + slot * i}
                  y={8}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.label}: ${nf.format(d.value)} ${valueLabel}`}
                  onPointerMove={() => show(i)}
                  onFocus={() => show(i)}
                  onBlur={hide}
                  className="outline-none focus-visible:stroke-royal-500"
                />
              </g>
            );
          })}
        </svg>
        <Tooltip tip={tip} />
      </div>
      <TableToggle rows={data.map((d) => [d.label, d.value])} head={["Month", valueLabel]} />
    </div>
  );
}

/** Ranked horizontal bars with direct value labels (few categories, labels always visible). */
export function BarList({ data, valueLabel, max: maxOverride }: { data: { label: string; value: number; hint?: string }[]; valueLabel: string; max?: number }) {
  const max = Math.max(1, maxOverride ?? Math.max(...data.map((d) => d.value)));
  return (
    <div>
      <ul className="space-y-2.5">
        {data.map((d) => (
          <li key={d.label} className="group" title={`${d.label}: ${nf.format(d.value)} ${valueLabel}${d.hint ? ` · ${d.hint}` : ""}`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate font-medium text-foreground">{d.label}</span>
              <span className="shrink-0 tabular-nums text-muted">
                <span className="font-semibold text-foreground">{nf.format(d.value)}</span>
                {d.hint && <span className="ml-1.5 text-subtle">{d.hint}</span>}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-r bg-background">
              <div className={cn("h-full rounded-r bg-royal-600 transition-[width,background-color] duration-500 group-hover:bg-royal-500", !d.value && "invisible")} style={{ width: `${(d.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <TableToggle rows={data.map((d) => [d.label, d.value])} head={["Category", valueLabel]} />
    </div>
  );
}

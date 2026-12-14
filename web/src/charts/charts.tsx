import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { scaleBand, scaleLinear, scaleTime } from "d3-scale";
import { area, line } from "d3-shape";
import { K, useKernel } from "../store.ts";
import "./charts.css";

export function useWidth<T extends HTMLElement>(fallback = 640): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || fallback);
    const ro = new ResizeObserver((es) => { for (const e of es) setW(Math.max(240, Math.round(e.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, w];
}

const kTick = (v: number) => (K.S.hide ? "" : Math.abs(v) >= 1000 ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "k" : Math.round(v).toLocaleString("pt-BR"));

/**
 * Shared tooltip that follows the pointer. It is portalled to <body>: inside a section with a
 * transform animation, position: fixed is relative to that section, not the window, and the box
 * landed hundreds of pixels from the cursor.
 */
function TipBox({ x, y, body }: { x: number; y: number; body: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { if (ref.current) setSize({ w: ref.current.offsetWidth, h: ref.current.offsetHeight }); }, [body]);
  const gap = 12;
  const left = x + gap + size.w > window.innerWidth - 4 ? Math.max(4, x - gap - size.w) : x + gap;
  const top = y + gap + size.h > window.innerHeight - 4 ? Math.max(4, y - gap - size.h) : y + gap;
  return createPortal(<div ref={ref} className="viz-tip" style={{ left, top, visibility: size.w ? "visible" : "hidden" }}>{body}</div>, document.body);
}
function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; body: ReactNode } | null>(null);
  const node = tip ? <TipBox x={tip.x} y={tip.y} body={tip.body} /> : null;
  return { node, show: (e: React.MouseEvent, body: ReactNode) => setTip({ x: e.clientX, y: e.clientY, body }), hide: () => setTip(null) };
}

export interface Series { key: string; label: string; role: string; stack?: string }
export interface MonthDatum { m: string; values: Record<string, number>; note?: string; faint?: boolean }

/** Grouped (and optionally stacked) bars per month, with an optional average line and a % line. */
export function MonthBars({ data, series, yLabel = "R$ por mês", height = 240, current, onPick, avg, rate, signed }: {
  data: MonthDatum[]; series: Series[]; yLabel?: string; height?: number; current?: string; onPick?: (m: string) => void;
  avg?: { value: number; label: string }; rate?: { values: (number | null)[]; label: string }; signed?: boolean;
}) {
  useKernel();
  const [ref, W] = useWidth<HTMLDivElement>();
  const tip = useTip();
  const pad = { l: 46, r: rate ? 40 : 12, t: 24, b: 26 };
  const groups = [...new Set(series.map((s) => s.stack || s.key))];
  const totals = data.map((d) => groups.map((g) => series.filter((s) => (s.stack || s.key) === g).reduce((a, s) => a + Math.max(0, d.values[s.key] || 0), 0)));
  const negs = data.map((d) => groups.map((g) => series.filter((s) => (s.stack || s.key) === g).reduce((a, s) => a + Math.min(0, d.values[s.key] || 0), 0)));
  const maxV = Math.max(1, ...totals.flat(), avg ? avg.value : 0);
  const minV = signed ? Math.min(0, ...negs.flat(), avg ? avg.value : 0) : 0;
  const x = scaleBand<string>().domain(data.map((d) => d.m)).range([pad.l, W - pad.r]).paddingInner(0.22).paddingOuter(0.08);
  const y = scaleLinear().domain([minV, maxV]).nice(4).range([height - pad.b, pad.t]);
  const gx = scaleBand<string>().domain(groups).range([0, x.bandwidth()]).paddingInner(0.08);
  const every = Math.max(1, Math.ceil(data.length / Math.max(4, Math.floor(W / 64))));
  const yr = scaleLinear().domain([-1, 1]).range([height - pad.b, pad.t]);
  return (
    <div ref={ref} className="viz">
      <svg width={W} height={height} role="img" aria-label={yLabel}>
        <text className="viz-axis-title" x={4} y={10}>{yLabel}</text>
        {y.ticks(4).map((v) => (
          <g key={v}>
            <line className={v === 0 ? "viz-zero" : "viz-grid"} x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />
            <text className="viz-tick" x={pad.l - 6} y={y(v) + 3} textAnchor="end">{kTick(v)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = x(d.m) as number;
          return (
            <g key={d.m} className={"viz-col" + (d.m === current ? " is-current" : "") + (d.faint ? " is-faint" : "") + (onPick ? " is-click" : "")}
              onClick={() => onPick && onPick(d.m)}
              onMouseMove={(e) => tip.show(e, <><b>{K.mLong(d.m)}</b>{series.map((s) => <div key={s.key} className="row"><i className={"viz-sw " + s.role} />{s.label}: <span className="num">{K.money(d.values[s.key] || 0)}</span></div>)}{rate && rate.values[i] != null ? <div>{rate.label}: <span className="num">{K.pct(rate.values[i])}</span></div> : null}{d.note ? <div className="dim">{d.note}</div> : null}</>)}
              onMouseLeave={tip.hide}>
              <rect className="viz-hit" x={x0 - (x.step() - x.bandwidth()) / 2} y={pad.t} width={x.step()} height={height - pad.t - pad.b} />
              {groups.map((g) => {
                let up = 0, down = 0;
                return series.filter((s) => (s.stack || s.key) === g).map((s) => {
                  const v = d.values[s.key] || 0;
                  const from = v >= 0 ? up : down;
                  const to = from + v;
                  if (v >= 0) up = to; else down = to;
                  const y0 = y(Math.max(from, to)), y1 = y(Math.min(from, to));
                  return <rect key={s.key} className={"viz-bar " + s.role} x={x0 + (gx(g) as number)} y={y0} width={Math.max(1, gx.bandwidth())} height={Math.max(v ? 1 : 0, y1 - y0)} rx={2} />;
                });
              })}
              {i % every === 0 || data.length <= 14 ? <text className="viz-tick" x={x0 + x.bandwidth() / 2} y={height - 8} textAnchor="middle">{data.length > 14 ? K.mLabel(d.m).replace("/20", "/") : K.mLabel(d.m).slice(0, 3)}</text> : null}
            </g>
          );
        })}
        {avg ? <g><line className="viz-avg" x1={pad.l} x2={W - pad.r} y1={y(avg.value)} y2={y(avg.value)} /><text className="viz-avg-t" x={W - pad.r} y={y(avg.value) - 4} textAnchor="end">{avg.label}</text></g> : null}
        {rate ? (() => {
          const pts = rate.values.map((v, i) => (v == null ? null : [(x(data[i].m) as number) + x.bandwidth() / 2, yr(v)] as [number, number]));
          let dPath = ""; let pen = false;
          pts.forEach((p) => { if (!p) { pen = false; return; } dPath += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; });
          return <g><path className="viz-rate" d={dPath} />{[-1, 0, 1].map((v) => <text key={v} className="viz-tick" x={W - pad.r + 6} y={yr(v) + 3}>{v * 100}%</text>)}</g>;
        })() : null}
      </svg>
      <div className="mv-legend viz-legend">
        {series.map((s) => <span key={s.key}><i className={"viz-sw " + s.role} /><b>{s.label}</b></span>)}
        {avg ? <span><i className="viz-sw viz-avg-sw" /><b>{avg.label}</b></span> : null}
        {rate ? <span><i className="viz-sw viz-rate-sw" /><b>{rate.label} (eixo da direita)</b></span> : null}
      </div>
      {tip.node}
    </div>
  );
}

/** Horizontal bars: one row per item, value at the end, optional reference mark. */
export function HBars({ rows, onPick, unit = "R$" }: { rows: { key: string; label: ReactNode; v: number; ref?: number | null; refLabel?: string; role?: string; sub?: ReactNode; flag?: ReactNode }[]; onPick?: (key: string) => void; unit?: string }) {
  useKernel();
  const max = Math.max(1, ...rows.map((r) => Math.max(Math.abs(r.v), r.ref || 0)));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <button type="button" key={r.key} className={"hbar" + (onPick ? " is-click" : "")} onClick={() => onPick && onPick(r.key)} disabled={!onPick}>
          <span className="hbar-l"><span className="hbar-name">{r.label}</span>{r.flag}{r.sub ? <span className="hbar-sub dim">{r.sub}</span> : null}</span>
          <span className="hbar-track">
            <i className={"hbar-fill " + (r.role || "viz-out")} style={{ width: (Math.max(0, r.v) / max) * 100 + "%" }} />
            {r.ref ? <i className="hbar-ref" style={{ left: (r.ref / max) * 100 + "%" }} title={r.refLabel} /> : null}
          </span>
          <span className="hbar-v num">{unit === "%" ? K.pct(r.v) : K.moneyK(r.v)}</span>
        </button>
      ))}
    </div>
  );
}

/** A dated line (the bank balance), with optional floor and event dots. */
export function DateLine({ points, floor, events, height = 220, onPick, yLabel = "R$" }: {
  points: { d: string; v: number }[]; floor?: number | null; events?: { d: string; v: number; k: string; label: string }[]; height?: number; onPick?: (m: string) => void; yLabel?: string;
}) {
  useKernel();
  const [ref, W] = useWidth<HTMLDivElement>();
  const tip = useTip();
  if (points.length < 2) return <div ref={ref} className="mv-empty">sem saldos nesse período</div>;
  const pad = { l: 46, r: 12, t: 24, b: 26 };
  const t0 = new Date(points[0].d), t1 = new Date(points[points.length - 1].d);
  const x = scaleTime().domain([t0, t1]).range([pad.l, W - pad.r]);
  const y = scaleLinear().domain([0, Math.max(floor || 0, ...points.map((p) => p.v)) * 1.08]).nice(4).range([height - pad.b, pad.t]);
  const ln = line<{ d: string; v: number }>().x((p) => x(new Date(p.d))).y((p) => y(p.v));
  const ar = area<{ d: string; v: number }>().x((p) => x(new Date(p.d))).y0(y(0)).y1((p) => y(p.v));
  return (
    <div ref={ref} className="viz">
      <svg width={W} height={height} role="img" aria-label="saldo ao longo do tempo"
        onClick={(e) => { if (!onPick) return; const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const d = x.invert(e.clientX - r.left); onPick(d.toISOString().slice(0, 7)); }}>
        <text className="viz-axis-title" x={4} y={10}>{yLabel}</text>
        {y.ticks(4).map((v) => <g key={v}><line className="viz-grid" x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} /><text className="viz-tick" x={pad.l - 6} y={y(v) + 3} textAnchor="end">{kTick(v)}</text></g>)}
        {x.ticks(Math.max(3, Math.floor(W / 110))).map((d) => <text key={+d} className="viz-tick" x={x(d)} y={height - 8} textAnchor="middle">{K.mLabel(d.toISOString().slice(0, 7)).replace("/20", "/")}</text>)}
        <path className="viz-area" d={ar(points) || ""} />
        <path className="viz-line" d={ln(points) || ""} />
        {floor ? <g><line className="viz-floor" x1={pad.l} x2={W - pad.r} y1={y(floor)} y2={y(floor)} /><text className="viz-avg-t" x={W - pad.r} y={y(floor) - 4} textAnchor="end">saldo mínimo {K.moneyK(floor)}</text></g> : null}
        {(events || []).filter((e) => e.d >= points[0].d && e.d <= points[points.length - 1].d).map((e, i) => {
          const cx = x(new Date(e.d)); const cy = height - pad.b - 8 - Math.min(40, Math.abs(e.v) / 400);
          return <g key={i} className={"viz-ev " + e.k} onMouseMove={(ev) => tip.show(ev, <><b>{K.dLabel(e.d)}</b><div>{e.label}: <span className="num">{K.money(e.v)}</span></div></>)} onMouseLeave={tip.hide}>
            <line x1={cx} x2={cx} y1={height - pad.b} y2={cy} /><circle cx={cx} cy={cy} r={3.2} />
          </g>;
        })}
      </svg>
      {tip.node}
    </div>
  );
}

export function Spark({ values, w = 120, h = 28 }: { values: number[]; w?: number; h?: number }) {
  const max = Math.max(1, ...values.map((v) => Math.abs(v || 0)));
  const step = w / Math.max(1, values.length - 1);
  let d = ""; values.forEach((v, i) => { d += (i ? "L" : "M") + (i * step).toFixed(1) + " " + (h - 2 - ((v || 0) / max) * (h - 4)).toFixed(1); });
  return <svg width={w} height={h} className="spark" aria-hidden="true"><path className="spark-a" d={d + `L${w} ${h}L0 ${h}Z`} /><path className="spark-l" d={d} /></svg>;
}

/** Days of a month as a calendar, shaded by spending. */
export function MonthHeat({ m, values, current, onDay }: { m: string; values: Record<number, number>; current?: string | null; onDay?: (d: string) => void }) {
  useKernel();
  const [y, mo] = m.split("-").map(Number);
  const first = new Date(y, mo - 1, 1).getDay();
  const days = new Date(y, mo, 0).getDate();
  const max = Math.max(1, ...Object.values(values));
  const cells: ReactNode[] = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => <div key={d} className="heat-h">{d}</div>);
  for (let i = 0; i < first; i++) cells.push(<div key={"e" + i} />);
  for (let d = 1; d <= days; d++) {
    const v = values[d] || 0;
    const lvl = v ? Math.min(4, 1 + Math.floor((v / max) * 4)) : 0;
    const ds = m + "-" + String(d).padStart(2, "0");
    cells.push(<button key={d} type="button" className={"heat-c l" + lvl + (current === ds ? " is-current" : "")} title={K.dLabel(ds) + ": " + K.money(v)} onClick={() => onDay && onDay(ds)}><span>{d}</span>{v ? <span className="heat-v num">{K.moneyK(v).replace("R$ ", "")}</span> : null}</button>);
  }
  return <div className="heat">{cells}</div>;
}

/** Bank balance from open to close, step by step (the old waterfall). */
export function Waterfall({ m, onStep }: { m: string; onStep?: (k: string) => void }) {
  useKernel();
  const w = K.waterfall(m);
  if (!w.b || w.b.open == null || w.b.close == null) return <div className="mv-empty">sem extrato de {K.mLong(m)}: não dá pra fechar o saldo</div>;
  const rows = [{ k: "open", label: "saldo em " + K.dShort(w.b.openDate), v: w.b.open, total: true }, ...w.steps.map((s) => ({ ...s, total: false })), { k: "close", label: "saldo em " + K.dShort(w.b.closeDate), v: w.b.close, total: true }];
  const max = Math.max(...rows.map((r) => Math.abs(r.v)), w.b.open + w.steps.filter((s) => s.v > 0).reduce((a, s) => a + s.v, 0));
  const TONE: Record<string, string> = { cripto: "viz-inv", corretora: "viz-inv", conta_sua_saida: "viz-inv", fatura_paga: "viz-card" };
  let run = 0;
  return (
    <div className="wf">
      {rows.map((r) => {
        let x0: number, x1: number;
        if (r.total) { x0 = 0; x1 = r.v; run = r.v; } else { x0 = run; x1 = run + r.v; run = x1; }
        const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
        const tone = r.total ? "viz-base" : r.v > 0 ? "viz-in" : TONE[r.k] || "viz-out";
        return (
          <button type="button" key={r.k} className={"wf-row" + (r.total ? " is-total" : "")} disabled={r.total || !onStep} onClick={() => !r.total && onStep && onStep(r.k)}>
            <span className="wf-l">{r.label}</span>
            <span className="wf-bar"><i className={tone} style={{ left: (Math.max(0, lo) / max) * 100 + "%", width: Math.max(0.6, ((hi - Math.max(0, lo)) / max) * 100) + "%" }} /></span>
            <span className={"num wf-v " + (r.total ? "" : r.v > 0 ? "pos" : "neg")}>{r.total ? K.money(r.v) : K.money(r.v, { sign: true })}</span>
          </button>
        );
      })}
      <div className={"notice " + (w.residual === 0 ? "" : "is-err")}><span className={"mv-dot " + (w.residual === 0 ? "is-ok" : "is-down")} /><span>{w.residual === 0 ? "fecha no centavo com o saldo que o banco imprime" : "não fecha: diferença de " + K.money(w.residual)}</span></div>
    </div>
  );
}

import { useState } from "react";
import { K, useKernel } from "../store.ts";
import { HBars, MonthBars } from "../charts/charts.tsx";
import type { QueryResult } from "./db.ts";

const MONEY = /valor|gasto|gastou|entrou|sobrou|saldo|investi|total|soma|salario|rendimento|fatura|emprest|voltou|media|mediana|^r\$|reais|custo|preco|preço|dark|sem_categoria/i;
const PCT = /taxa|pct|percent|parte|share|proporcao|proporção/i;
const isNum = (v: unknown) => typeof v === "number";
const isMonth = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);

export function fmtCell(col: string, v: string | number | null) {
  if (v === null) return "—";
  if (typeof v !== "number") return v;
  if (PCT.test(col) && Math.abs(v) <= 1.5) return K.pct(v);
  if (MONEY.test(col)) return K.money(v);
  return Number.isInteger(v) ? K.int(v) : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** A chart when the result has the shape of one: a label column followed by numeric ones. */
function AutoChart({ r }: { r: QueryResult }) {
  if (r.rows.length < 2 || r.columns.length < 2) return null;
  const numCols = r.columns.map((c, i) => ({ c, i })).filter(({ i }) => i > 0 && r.rows.every((row) => row[i] === null || isNum(row[i])));
  if (!numCols.length) return null;
  const moneyCols = numCols.filter(({ c }) => !PCT.test(c)).slice(0, 4);
  if (!moneyCols.length) return null;
  const roles = ["viz-hl", "viz-out", "viz-in", "viz-inv"];
  if (r.rows.every((row) => isMonth(row[0])) && r.rows.length <= 120) {
    const rows = r.rows.slice().sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    return <MonthBars data={rows.map((row) => ({ m: String(row[0]), values: Object.fromEntries(moneyCols.map(({ c, i }) => [c, Number(row[i] || 0)])) }))} series={moneyCols.map(({ c }, k) => ({ key: c, label: c, role: roles[k] }))} signed yLabel={moneyCols.map((x) => x.c).join(", ")} height={220} />;
  }
  if (r.rows.length <= 40 && typeof r.rows[0][0] === "string") {
    const { c, i } = moneyCols[0];
    return <HBars rows={r.rows.map((row, k) => ({ key: String(k), label: String(row[0]), v: Number(row[i] || 0), role: "viz-hl" }))} unit={PCT.test(c) ? "%" : "R$"} />;
  }
  return null;
}

export function ResultView({ r, initialLimit = 200 }: { r: QueryResult; initialLimit?: number }) {
  useKernel();
  const [limit, setLimit] = useState(initialLimit);
  return (
    <div className="stack">
      <AutoChart r={r} />
      <div className="scrollx sql-result">
        <table className="tbl">
          <thead><tr>{r.columns.map((c, i) => <th key={i} className={r.rows.length && isNum(r.rows[0][i]) ? "r" : undefined}>{c}</th>)}</tr></thead>
          <tbody>
            {r.rows.length ? r.rows.slice(0, limit).map((row, k) => <tr key={k}>{row.map((v, i) => <td key={i} className={isNum(v) ? "r num" : undefined}>{fmtCell(r.columns[i], v)}</td>)}</tr>)
              : <tr><td className="empty" colSpan={Math.max(1, r.columns.length)}>nenhuma linha</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="row dim small">
        <span>{K.pl(r.rows.length, "linha")}{r.truncated ? " (cortado em 5.000)" : ""} · {Math.round(r.ms)} ms</span>
        {r.rows.length > limit ? <button type="button" className="mv-btn is-sm is-ghost" onClick={() => setLimit(limit + 500)}>mostrar todas</button> : null}
      </div>
    </div>
  );
}

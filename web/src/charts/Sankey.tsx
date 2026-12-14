import { useMemo, useState } from "react";
import { sankey, sankeyLinkHorizontal } from "d3-sankey";
import { K, useKernel } from "../store.ts";
import { DARK } from "../kernel/kernel.ts";
import { useWidth } from "./charts.tsx";

interface N { id: string; label: string; v: number; kind: string; mega?: string; cat?: string; small?: boolean }

/**
 * Where the money came from and where it went over a range. The nodes and their values are
 * the old ECharts-free sankey's (parts.js P.sankey) unchanged: income on the left, "entrou" in
 * the middle, spending groups and the equation's other terms on the right; a group opens into
 * its categories.
 */
export function FlowSankey({ from, to, onLeaf, onFlow }: { from: string | null; to: string | null; onLeaf?: (mega: string, cat: string) => void; onFlow?: (flows: string[]) => void }) {
  useKernel();
  const [ref, W] = useWidth<HTMLDivElement>(900);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [showSmall, setShowSmall] = useState(false);

  const model = useMemo(() => {
    const rg = K.rangeAgg(from, to);
    const out: Record<string, number> = {}, sub: Record<string, number> = {};
    for (const m of rg.months) { const ag = K.agg(m); for (const [k, v] of Object.entries(ag.byMega)) out[k] = (out[k] || 0) + v; for (const [k, v] of Object.entries(ag.byCat)) sub[k] = (sub[k] || 0) + v; }
    const salario = rg.months.reduce((s, m) => { const f = K.agg(m).flows; return s + (f.salario || 0) + (f.salario_conta_sua || 0); }, 0);
    const outras = rg.entrouP - salario;
    const catSum = Object.values(out).reduce((x, y) => x + y, 0) - rg.vale;
    const terms: N[] = [
      { id: "inv", label: rg.investLiq >= 0 ? "investiu" : "voltou dos investimentos", v: rg.investLiq, kind: "inv" },
      { id: "emp", label: rg.emprestLiq >= 0 ? "emprestou" : "te devolveram empréstimos", v: rg.emprestLiq, kind: "inv" },
      { id: "card", label: rg.gastou - catSum >= 0 ? "fatura paga de compras anteriores" : "compras no cartão ainda não pagas", v: rg.gastou - catSum, kind: "card" },
      { id: "sav", label: rg.saldoVar >= 0 ? "saldo da conta subiu" : "saiu do saldo da conta", v: rg.saldoVar - rg.outrosInt, kind: rg.saldoVar >= 0 ? "sav" : "def" },
      { id: "valesav", label: rg.valeIn - rg.vale >= 0 ? "ficou no saldo do vale" : "saiu do saldo do vale", v: rg.valeIn - rg.vale, kind: rg.valeIn - rg.vale >= 0 ? "sav" : "def" },
    ];
    const left: N[] = [{ id: "in:salario", label: "salário", v: salario, kind: "in" }, { id: "in:outras", label: "outras entradas", v: outras, kind: "in" }, { id: "in:rend", label: "rendimento do CDB", v: rg.rendP, kind: "in" }, { id: "in:vale", label: "vale-refeição", v: rg.valeIn, kind: "in" }].filter((n) => n.v > 0.5);
    let right: N[] = Object.entries(out).filter(([, v]) => v > 0.5).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ id: "exp:" + k, mega: k, label: K.megaLabel(k), v, kind: DARK.includes(k) ? "dark" : "exp" }));
    const negCats = Object.entries(out).filter(([, v]) => v < -0.5).reduce((x, [, v]) => x - v, 0);
    if (negCats) left.push({ id: "in:devol", label: "devoluções de compras", v: negCats, kind: "in" });
    for (const tm of terms) { if (tm.v > 0.5) right.push(tm); else if (tm.v < -0.5) left.push({ ...tm, v: -tm.v, kind: tm.kind === "sav" ? "def" : "in" }); }
    const totalIn = left.reduce((x, n) => x + n.v, 0);
    const thr = 0.012 * Math.max(1, totalIn);
    if (!showSmall) {
      const smallR = right.filter((n) => n.mega && n.v < thr && !open.has(n.mega));
      if (smallR.length > 1) { right = right.filter((n) => !smallR.includes(n)); right.push({ id: "exp:_small", label: "outros " + K.pl(smallR.length, "grupo"), v: smallR.reduce((x, n) => x + n.v, 0), kind: "exp", small: true }); }
    }
    const leaves: (N & { parent: string })[] = [];
    for (const r of right) if (r.mega && open.has(r.mega)) for (const [sk, v] of Object.entries(sub).filter(([s]) => s.startsWith(r.mega + "|")).sort((a, b) => b[1] - a[1])) if (v > 0.5) leaves.push({ id: "sub:" + sk, parent: r.id, mega: r.mega, cat: sk.split("|")[1], label: K.catLabel(r.mega, sk.split("|")[1]), v, kind: "sub" });
    return { left, right, leaves, totalIn, months: rg.months.length };
  }, [from, to, open, showSmall, K.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const H = Math.max(340, 24 * Math.max(model.left.length, model.right.length, model.leaves.length) + 40);
  const graph = useMemo(() => {
    const nodes = [...model.left, { id: "mid", label: "entrou", v: model.totalIn, kind: "mid" } as N, ...model.right, ...model.leaves].map((n) => ({ ...n }));
    const links = [
      ...model.left.map((n) => ({ source: n.id, target: "mid", value: n.v })),
      ...model.right.map((n) => ({ source: "mid", target: n.id, value: n.v })),
      ...model.leaves.map((n) => ({ source: n.parent, target: n.id, value: n.v })),
    ];
    const lm = W < 560 ? 96 : 150, rm = W < 560 ? 104 : 190;
    const gen = sankey<N, { source: string; target: string; value: number }>().nodeId((d) => d.id).nodeWidth(12).nodePadding(10).extent([[lm, 8], [Math.max(lm + 200, W - rm), H - 8]]).nodeSort(null);
    try { return gen({ nodes: nodes as any, links: links as any }); } catch { return null; }
  }, [model, W, H]);

  const click = (n: any) => {
    if (n.small) { setShowSmall(true); return; }
    if (n.mega && n.kind !== "sub") { const s = new Set(open); if (s.has(n.mega)) s.delete(n.mega); else s.add(n.mega); setOpen(s); return; }
    if (n.kind === "sub" && onLeaf) onLeaf(n.mega, n.cat);
    if (n.id === "inv" && onFlow) onFlow(["cripto", "corretora", "conta_sua_saida", "voltou", "conta_sua_entrada"]);
    if (n.id === "emp" && onFlow) onFlow(["emprestou", "devolveram"]);
  };
  const maxDepth = graph ? Math.max(...graph.nodes.map((n: any) => n.depth)) : 0;

  return (
    <div ref={ref} className="viz sankey">
      {graph ? (
        <svg width={W} height={H} role="img" aria-label="de onde veio e pra onde foi o dinheiro">
          {graph.links.map((l: any, i: number) => (
            <path key={i} className={"sk-link " + (l.target.kind === "mid" ? l.source.kind : l.target.kind)} d={sankeyLinkHorizontal()(l) || ""} strokeWidth={Math.max(1, l.width)} onClick={() => click(l.target.kind === "mid" ? l.source : l.target)}>
              <title>{(l.target.kind === "mid" ? l.source.label : l.target.label) + ": " + K.money(l.value)}</title>
            </path>
          ))}
          {graph.nodes.map((n: any) => {
            const first = n.depth === 0, last = n.depth === maxDepth;
            const tx = first ? n.x0 - 6 : n.x1 + 6;
            return (
              <g key={n.id} className={"sk-node " + n.kind + (n.mega || n.small || n.kind === "sub" ? " is-click" : "")} onClick={() => click(n)}>
                <rect x={n.x0} y={n.y0} width={n.x1 - n.x0} height={Math.max(1, n.y1 - n.y0)} rx={2} />
                {n.kind === "mid" ? null : <text x={tx} y={(n.y0 + n.y1) / 2} dy="0.35em" textAnchor={first ? "end" : "start"} className={last || first ? "" : "is-mid"}>
                  {n.label}{n.mega && n.kind !== "sub" ? (open.has(n.mega) ? " ▾" : " ▸") : ""}
                  <tspan className="sk-v num">{"  " + K.moneyK(n.v)}</tspan>
                </text>}
              </g>
            );
          })}
        </svg>
      ) : <div className="mv-empty">sem dados nesse período</div>}
      <div className="row small dim">
        <span>esquerda: de onde veio · direita: pra onde foi (cartão pela data da compra) · clique num grupo pra abrir; numa categoria, pra ver os lançamentos</span>
        <button type="button" className="mv-btn is-sm is-ghost" onClick={() => setOpen(new Set(model.right.filter((n) => n.mega).map((n) => n.mega as string)))}>abrir tudo</button>
        <button type="button" className="mv-btn is-sm is-ghost" onClick={() => { setOpen(new Set()); setShowSmall(false); }}>fechar tudo</button>
      </div>
    </div>
  );
}

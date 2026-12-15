import { useState } from "react";
import type { ReactNode } from "react";
import { K } from "../store.ts";
import { DARK, suggestPattern } from "../kernel/kernel.ts";
import type { Filter, Tx } from "../kernel/types.ts";
import { DateLine, HBars, MonthBars, MonthHeat, Waterfall } from "../charts/charts.tsx";
import type { MonthDatum } from "../charts/charts.tsx";
import { FlowSankey } from "../charts/Sankey.tsx";
import { TxTable } from "../ui/TxTable.tsx";
import { CloseChecklist, ConfidenceList, CoverageMatrix, Inbox, MonthAlerts, MonthEquation, MonthPivot, Paychecks, PendingBox, PlanRows, PlanSettings, inboxItems, loadDone } from "./parts.tsx";
import { PLAN_FROM, lastMonths, monthRange, openDoc, setMonth, showTx } from "./go.ts";
import { showToast } from "../store.ts";

export type Scope = "month" | "period" | "none";
export interface Ctx { m: string; from: string | null; to: string | null; periodLabel: string; months: string[] }
export interface Answer { figure: string; unit: string; tone?: string; sentence: string; n: string; how: ReactNode }
export interface Question {
  id: string;
  group: string;
  text: (c: Ctx) => string;
  short: string;
  scope: Scope;
  answer: (c: Ctx) => Answer;
  resumo: (c: Ctx) => ReactNode;
  meses: (c: Ctx) => ReactNode;
  /** The transactions that make the number: a filter (opens in Lançamentos too) or a list. */
  lancamentos: (c: Ctx) => { F?: Filter; txs?: Tx[]; note?: string; sort?: string };
  badge?: () => number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const median = (xs: number[]) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); const i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const avgPrior = (m: string, f: (m: string) => number) => { const ms = K.months().filter((x) => x < m && K.coverage().ex.has(x)).slice(-12); return ms.length ? sum(ms.map(f)) / ms.length : null; };
const pick = (m: string) => setMonth(m);
const series24 = (c: Ctx) => lastMonths(c.m, 24);
const INV_FLOWS = ["cripto", "corretora", "conta_sua_saida", "voltou", "conta_sua_entrada"];
const INCOME_FLOWS = ["salario", "salario_conta_sua", "renda_outra", "rendimento"];
const ESSENTIAL = ["moradia", "alimentacao", "utilidades", "saude", "transporte"];
const rangeOf = (c: Ctx): Filter => ({ preset: "custom", from: c.from, to: c.to });
const hasExtrato = (m: string) => K.coverage().ex.has(m);
/** Months with the extrato and every fatura: the only ones fit for averages of spending. */
const complete = (m: string) => !!K.monthCov(m)?.complete;
const lastComplete = (m: string, n: number) => K.months().filter((x) => x <= m && complete(x)).slice(-n);
const missing = (m: string) => "Falta o extrato de " + K.mLong(m) + ": sem ele não dá pra saber o que entrou e saiu da conta.";
/** What counts against the minimum balance: the Itaú close, plus the other balances you typed, for the newest closed month (the same rule as the plan rows). */
const available = (m: string, itauClose: number) => (m === K.closedMonth() ? itauClose + K.S.snaps.reduce((x, s) => x + s.v, 0) : itauClose);
/** The 12 months up to m, counting only those that have an extrato. */
const ago12 = (m: string) => {
  const win = lastMonths(m, 12), months = win.filter(hasExtrato);
  const n = K.pl(months.length, "mês", "meses");
  return { from: win[0] + "-01", to: K.monthEnd(m), months, n, span: (months.length === win.length ? "Nos " + n + " até " : "Nos " + n + " com extrato até ") + K.mLabel(m) };
};

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return <section className="qsec"><div className="qsec-h"><h3>{title}</h3>{aside}</div>{children}</section>;
}

function fechouSentence(m: string) {
  const a = K.agg(m);
  const inc = a.entrouP + a.rendP, sob = a.sobrouP, avg = avgPrior(m, (x) => K.agg(x).sobrouP);
  const s1 = a.noIncome ? "Quase nada entrou no Itaú em " + K.mLabel(m) + " (" + K.moneyK(inc) + "); gastou " + K.moneyK(a.gastou) + " do saldo." : sob >= 0 ? "Sobraram " + K.moneyK(sob) + " depois dos gastos (" + K.pct(sob / inc) + " do que entrou)." : "Gastou " + K.moneyK(-sob) + " a mais do que entrou.";
  const s2 = avg != null && !a.noIncome ? " Nos 12 meses antes " + (avg >= 0 ? "sobravam em média " + K.moneyK(avg) : "faltavam em média " + K.moneyK(-avg)) + "." : "";
  const inv = a.investLiq, sv = a.saldoVar;
  const bits = [inv >= 0.5 ? "investiu " + K.moneyK(inv) : inv <= -0.5 ? K.moneyK(-inv) + " voltaram dos investimentos" : "não investiu nada"];
  if (a.emprestLiq >= 0.5) bits.push("emprestou " + K.moneyK(a.emprestLiq)); else if (a.emprestLiq <= -0.5) bits.push("te devolveram " + K.moneyK(-a.emprestLiq) + " de empréstimos");
  const s3 = bits.join(", ") + (Math.abs(sv) < 0.5 ? " e o saldo da conta não mudou." : " e o saldo da conta " + (sv >= 0 ? "subiu " : "caiu ") + K.moneyK(Math.abs(sv)) + ".");
  return { text: s1 + s2 + " " + s3.charAt(0).toUpperCase() + s3.slice(1), good: sob >= 0 && (avg === null || sob >= avg * 0.8) };
}

function CategoryDetail({ mega, m, onBack }: { mega: string; m: string; onBack: () => void }) {
  const ms = lastMonths(m, 24);
  const txs = K.TX.filter((t) => t.flow === "gasto" && t.m === mega && t.d.slice(0, 7) >= ms[0] && t.d.slice(0, 7) <= m);
  const merch: Record<string, number> = {}; for (const t of txs) { const k = K.catLabel(t.m, t.c); merch[k] = (merch[k] || 0) + K.spendOf(t); }
  const full = ms.filter(complete);
  const avg = full.length ? sum(full.map((x) => K.agg(x).byMega[mega] || 0)) / full.length : 0;
  const cats = Object.entries(K.agg(m).byCat).filter(([k]) => k.startsWith(mega + "|")).sort((a, b) => b[1] - a[1]);
  const rules = K.S.rules.filter((r) => r.mega === mega);
  const [bud, setBud] = useState(K.S.plan.budgets[mega] ? String(K.S.plan.budgets[mega]) : "");
  return (
    <div className="stack">
      <div className="row"><button type="button" className="mv-btn is-sm is-ghost" onClick={onBack}>← todos os grupos</button><h4 className="grow">{K.megaLabel(mega)}</h4>
        <label className="check">limite por mês <input className="mv-input is-sm" type="number" step={50} min={0} placeholder="sem limite" value={bud} onChange={(e) => setBud(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={async () => { if ((+bud || null) === (K.S.plan.budgets[mega] || null)) return; const r = await K.saveBudget(mega, +bud || null); if (r.ok) showToast("limite salvo"); else showToast(r.why || "erro", "err"); }} disabled={K.S.lock} /></label></div>
      <MonthBars data={ms.map((x) => ({ m: x, values: { v: K.agg(x).byMega[mega] || 0 } }))} series={[{ key: "v", label: K.megaLabel(mega) + " por mês", role: "viz-out" }]} current={m} onPick={pick} height={160}
        avg={K.S.plan.budgets[mega] ? { value: K.S.plan.budgets[mega], label: "limite " + K.moneyK(K.S.plan.budgets[mega]) } : undefined} />
      <div className="qgrid">
        <Section title={"categorias em " + K.mLabel(m)}>{cats.length ? <HBars rows={cats.map(([k, v]) => ({ key: k, label: K.catLabel(mega, k.split("|")[1]), v }))} onPick={(k) => showTx({ ...monthRange(m), cats: [k], comp: true })} /> : <p className="dim small">nada em {K.mLabel(m)}.</p>}</Section>
        <Section title="o que mais pesa (24 meses)"><HBars rows={Object.entries(merch).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ key: k, label: k, v }))} onPick={(k) => showTx({ preset: "tudo", megas: [mega], q: k })} /></Section>
      </div>
      {["alimentacao", "compra_loja", "compra_online", "assinatura", "transporte", "doacao"].includes(mega) && avg > 0 ? <p className="small muted">Média de {K.moneyK(avg)} por mês, em {K.pl(full.length, "mês completo", "meses completos")}. Pra pagar isso pra sempre só com rendimento, precisaria de {K.moneyK(avg * 300)} guardados (25 vezes o gasto de um ano).</p> : null}
      <p className="small dim">{rules.length ? K.pl(rules.length, "regra manda", "regras mandam") + " lançamentos pra cá." : "nenhuma regra manda lançamentos pra cá."}</p>
    </div>
  );
}

function WhereMoneyWent({ m }: { m: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const a = K.agg(m), c = K.monthCov(m);
  const before = lastComplete(K.prevM(m), 12);
  const prior = (f: (x: string) => number) => sum(before.map(f)) / Math.max(1, before.length);
  const avgName = "média de " + K.pl(before.length, "mês completo", "meses completos");
  if (open) return <CategoryDetail mega={open} m={m} onBack={() => setOpen(null)} />;
  const megas = Object.keys(K.agg("*").byMega).filter((x) => !DARK.includes(x)).sort((x, y) => (a.byMega[y] || 0) - (a.byMega[x] || 0));
  const rows = megas.map((mg) => {
    const v = a.byMega[mg] || 0, avg = prior((x) => K.agg(x).byMega[mg] || 0), bud = K.S.plan.budgets[mg];
    const hot = avg > 100 && v > avg * 1.5 && v - avg > 100;
    return { key: mg, label: K.megaLabel(mg), v, ref: avg, refLabel: avgName, sub: avgName + " " + K.moneyK(avg) + (bud ? " · limite " + K.moneyK(bud) : ""), flag: hot ? <span className="mv-pill is-warn">1,5× a média</span> : bud && v > bud ? <span className="mv-pill is-down">passou do limite</span> : undefined };
  }).filter((r) => Math.abs(r.v) >= 1 || Math.abs(r.ref) >= 1);
  return (
    <div className="stack">
      {c && !c.complete ? <div className="notice is-warn"><span className="mv-dot is-warn" /><span>categorias pela data da compra; {K.covReason(c)}.</span></div> : null}
      {a.vale || a.valeIn ? <p className="small dim">inclui {K.money(a.vale)} pagos com o vale-refeição (Swile), que não passa pela conta; o vale recebeu {K.money(a.valeIn)} em {K.mLabel(m)}.</p> : null}
      <div className="qgrid">
        <Section title="por grupo (clique pra abrir)">
          {a.dark >= 1 ? <HBars rows={[{ key: "dark", label: "sem categoria", v: a.dark, role: "viz-warn", sub: K.pl(a.darkN, "lançamento") }]} onPick={() => showTx({ ...monthRange(m), dark: true })} /> : null}
          <HBars rows={rows} onPick={(k) => setOpen(k)} />
        </Section>
        <Section title="pra onde foi o dinheiro da conta"><Waterfall m={m} onStep={(k) => showTx({ ...monthRange(m), flows: [k], internal: true, acc: ["conta"] })} />
          <p className="dim small">fatura paga na conta: {K.money(a.faturaPaga)} · compras no cartão com data de {K.mLabel(m)}: {K.money(a.card)}</p></Section>
      </div>
    </div>
  );
}

function PlanUnit({ m }: { m: string }) {
  const [edit, setEdit] = useState(false);
  const on = m >= PLAN_FROM;
  if (!hasExtrato(m)) return <div className="notice is-warn"><span className="mv-dot is-warn" /><span>{missing(m)}</span></div>;
  return (
    <div className="qgrid">
      <Section title="o plano" aside={<button type="button" className="mv-btn is-sm is-ghost" onClick={() => setEdit((v) => !v)}>{edit ? "pronto" : "editar metas"}</button>}>
        {edit ? <PlanSettings /> : null}
        {on ? <PlanRows m={m} /> : <p className="small dim">as metas de hoje não valem pra esse mês.</p>}
      </Section>
      <Section title="salários do mês"><Paychecks m={m} withGoal={on} /></Section>
    </div>
  );
}

function DaysUnit({ m }: { m: string }) {
  const [day, setDay] = useState<string | null>(null);
  const per: Record<number, number> = {};
  for (const t of K.txOfMonth(m)) if (t.flow === "gasto") per[+t.d.slice(8)] = (per[+t.d.slice(8)] || 0) + K.spendOf(t);
  return (
    <div className="qgrid">
      <Section title={"gasto por dia em " + K.mLabel(m)}><MonthHeat m={m} values={per} current={day} onDay={setDay} /></Section>
      <Section title={day ? K.dLabel(day) : "clique num dia"}>{day ? <TxTable txs={K.TX.filter((t) => t.d === day && !t.sw)} pageSize={20} noSrc empty="nada neste dia" /> : <p className="dim small">os lançamentos do dia aparecem aqui.</p>}</Section>
    </div>
  );
}

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function weekdaySpend(months: string[]) {
  const tot = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
  for (const m of months) {
    const [y, mo] = m.split("-").map(Number);
    for (let d = 1; d <= new Date(y, mo, 0).getDate(); d++) cnt[new Date(y, mo - 1, d).getDay()]++;
    for (const t of K.txOfMonth(m)) if (t.flow === "gasto") tot[new Date(t.d + "T12:00").getDay()] += K.spendOf(t);
  }
  return tot.map((v, i) => ({ i, v: cnt[i] ? v / cnt[i] : 0 }));
}

function recurring(m: string) {
  const ms = lastComplete(m, 6);
  const by = new Map<string, { key: string; label: string; months: Set<string>; total: number; txs: Tx[]; mega: string; cat: string }>();
  for (const t of K.TX) {
    if (t.flow !== "gasto" || K.spendOf(t) <= 0 || !ms.includes(t.d.slice(0, 7))) continue;
    const key = suggestPattern(t.ds);
    if (!key) continue;
    const e = by.get(key) || { key, label: t.ds.replace(/\s*-?\d{2}\/\d{2}$/, ""), months: new Set(), total: 0, txs: [], mega: t.m, cat: t.c };
    e.months.add(t.d.slice(0, 7)); e.total += K.spendOf(t); e.txs.push(t);
    by.set(key, e);
  }
  return { months: ms, items: [...by.values()].filter((e) => e.months.size >= Math.min(4, ms.length) && ms.length >= 3).sort((a, b) => b.total - a.total) };
}

export const QUESTIONS: Question[] = [
  {
    id: "fechou", group: "o mês", short: "o mês fechou bem?", scope: "month",
    text: (c) => "O mês de " + K.mLong(c.m) + " fechou bem?",
    answer: (c) => {
      if (!hasExtrato(c.m)) return { figure: "—", unit: "sobrou no mês", sentence: missing(c.m), n: "sem extrato", how: "sobrou = entrou − gastou, e os dois vêm do extrato." };
      const a = K.agg(c.m); const s = fechouSentence(c.m); const conf = K.confidence(c.m);
      return { figure: K.money(a.sobrouP), unit: "sobrou no mês", tone: s.good ? "pos" : a.sobrouP >= 0 ? "warn-t" : "neg", sentence: s.text, n: K.pl(K.txOfMonth(c.m).length, "lançamento") + " · confiança " + conf.level,
        how: "sobrou = entrou − gastou. 'Entrou' é salário, outras entradas e rendimento do CDB; 'gastou' é o que saiu da conta pra gastar, com o cartão contado quando a fatura é paga. A média é dos 12 meses anteriores com extrato. Verde: sobrou pelo menos 80% dessa média; amarelo: sobrou menos que isso; vermelho: gastou mais do que entrou." };
    },
    resumo: (c) => <div className="stack"><MonthEquation m={c.m} /><MonthAlerts m={c.m} /></div>,
    meses: (c) => {
      const ms = series24(c); const avg = avgPrior(c.m, (x) => K.agg(x).sobrouP);
      return <MonthBars data={ms.map((m) => ({ m, values: { v: K.agg(m).sobrouP }, faint: !hasExtrato(m) }))} series={[{ key: "v", label: "sobrou", role: "viz-hl" }]} signed current={c.m} onPick={pick}
        avg={avg != null ? { value: avg, label: "média dos 12 meses antes " + K.moneyK(avg) } : undefined} rate={{ values: ms.map((m) => K.agg(m).rate), label: "% do que entrou" }} />;
    },
    lancamentos: (c) => ({ F: { ...monthRange(c.m), internal: true }, sort: "valor" }),
  },
  {
    id: "pra-onde", group: "o mês", short: "pra onde foi o dinheiro?", scope: "month",
    text: (c) => "Pra onde foi o dinheiro em " + K.mLong(c.m) + "?",
    answer: (c) => {
      const a = K.agg(c.m);
      const top = Object.entries(a.byMega).filter(([k, v]) => !DARK.includes(k) && v > 0).sort((x, y) => y[1] - x[1]).slice(0, 3);
      const share = a.spend > 0 ? sum(top.map(([, v]) => v)) / a.spend : 0;
      return { figure: K.money(a.spend), unit: "gastos do mês por categoria (cartão pela data da compra)", tone: "neg",
        sentence: (top.length ? "Os maiores grupos foram " + top.map(([k, v]) => K.megaLabel(k) + " (" + K.moneyK(v) + ")").join(", ") + "; juntos são " + K.pct(share) + " do total." + (a.darkN ? " " + K.pl(a.darkN, "gasto ainda está", "gastos ainda estão") + " sem categoria (" + K.moneyK(a.dark) + ")." : "") : "Nenhum gasto em " + K.mLong(c.m) + ".") + (hasExtrato(c.m) ? "" : " Falta o extrato: os gastos da conta não estão aqui."),
        n: K.pl(K.txOfComp(c.m).filter((t) => t.flow === "gasto").length, "gasto") + " · cartão pela data da compra",
        how: "soma dos gastos do mês por grupo. Aqui o cartão conta pela data da compra (não quando a fatura é paga), o aluguel pago no fim do mês anterior conta no mês a que se refere, e devoluções abatem do grupo da compra. O vale-refeição entra junto. Por isso este total não é o 'gastou' de 'o mês fechou bem?', que conta o que saiu da conta: débitos mais a fatura paga no mês." };
    },
    resumo: (c) => <WhereMoneyWent m={c.m} />,
    meses: (c) => <div className="stack"><p className="small dim">clique num número pra ver os lançamentos daquele grupo naquele mês.</p><MonthPivot months={lastMonths(c.m, 12)} onCell={(m, mega) => showTx({ from: m + "-01", to: K.monthEnd(m), megas: [mega], comp: true })} /></div>,
    lancamentos: (c) => ({ F: { ...monthRange(c.m), comp: true }, sort: "valor" }),
  },
  {
    id: "plano", group: "o mês", short: "estou no plano?", scope: "month",
    text: (c) => "Estou no plano em " + K.mLong(c.m) + "?",
    answer: (c) => {
      if (c.m < PLAN_FROM) return { figure: "—", unit: "metas cumpridas", sentence: "As metas começaram em " + K.mLong(PLAN_FROM) + "; " + K.mLong(c.m) + " fica de fora.", n: "sem metas", how: "as metas de hoje não valem pra meses antes de " + K.mLong(PLAN_FROM) + "." };
      if (!hasExtrato(c.m)) return { figure: "—", unit: "metas cumpridas", sentence: missing(c.m), n: "sem extrato", how: "todas as metas são conferidas com o extrato." };
      const a = K.agg(c.m), b = K.balance(c.m), pl = K.S.plan;
      const rent = -K.txOfComp(c.m).filter((t) => t.m === "moradia" && t.c === "aluguel").reduce((s, t) => s + t.a, 0);
      const checks = [pl.btc ? a.investLiq >= pl.btc * 0.95 : null, pl.cdb && b && b.open != null && b.close != null ? b.close - b.open >= pl.cdb * 0.95 : null, pl.rent ? rent <= pl.rent * 1.05 : null, pl.floor && b && b.close != null ? available(c.m, b.close) >= pl.floor : null].filter((x) => x !== null) as boolean[];
      const ok = checks.filter(Boolean).length;
      return { figure: checks.length ? ok + " de " + checks.length : "—", unit: "metas cumpridas", tone: checks.length && ok === checks.length ? "pos" : "warn-t",
        sentence: !checks.length ? "Nenhuma meta definida: use 'editar metas'." : "Investiu " + K.moneyK(a.investLiq) + (pl.btc ? " de " + K.moneyK(pl.btc) : "") + ", pagou " + K.moneyK(rent) + " de aluguel" + (pl.rent ? " (meta " + K.moneyK(pl.rent) + ")" : "") + (b && b.close != null ? " e terminou o mês com " + K.moneyK(available(c.m, b.close)) + (c.m === K.closedMonth() && K.S.snaps.length ? " disponíveis, contando o que você informou de outros bancos" : " no Itaú") + (pl.floor ? "; o mínimo é " + K.moneyK(pl.floor) : "") : "") + ".",
        n: K.pl(checks.length, "meta"), how: "cada barra compara o mês com a meta: investimentos é o que foi pra cripto, corretora ou outra conta menos o que voltou; CDB é quanto o saldo do Itaú mudou; aluguel é o aluguel que se refere ao mês escolhido; saldo mínimo é o saldo do Itaú no fim do mês (no último mês fechado, somado ao que você informou de outros bancos). Uma meta conta como cumprida a 95% (ou até 5% acima, no aluguel)." };
    },
    resumo: (c) => <PlanUnit m={c.m} />,
    meses: (c) => {
      const ms = lastMonths(c.m, 24).filter((m) => m >= PLAN_FROM);
      return ms.length ? <MonthBars data={ms.map((m) => ({ m, values: { v: K.agg(m).investLiq } }))} series={[{ key: "v", label: "investiu (foi − voltou)", role: "viz-inv" }]} signed current={c.m} onPick={pick}
        avg={K.S.plan.btc ? { value: K.S.plan.btc, label: "meta " + K.moneyK(K.S.plan.btc) } : undefined} /> : <p className="dim small">sem meses com plano antes de {K.mLong(c.m)}.</p>;
    },
    lancamentos: (c) => ({ txs: K.txOfMonth(c.m).filter((t) => INV_FLOWS.includes(t.flowP) || (t.m === "moradia" && t.c === "aluguel") || ((t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000)), note: "investimentos, aluguel e salários do mês" }),
  },
  {
    id: "confiar", group: "o mês", short: "posso confiar nos números?", scope: "month",
    text: (c) => "Posso confiar nos números de " + K.mLong(c.m) + "?",
    answer: (c) => {
      const conf = K.confidence(c.m), cov = K.monthCov(c.m);
      return { figure: conf.level, unit: "confiança", tone: conf.level === "alta" ? "pos" : conf.level === "média" ? "warn-t" : "neg",
        sentence: conf.level !== "alta" ? conf.issues.filter((i) => i.sev !== "info").map((i) => i.t).join("; ") + "." : cov && cov.complete ? "Sim: o extrato e as duas faturas estão no ofin, conferem com o que cada PDF imprime e o mês fecha no centavo com o saldo do banco." : "Os totais sim: o extrato está no ofin e o mês fecha no centavo com o saldo do banco. As categorias do cartão ainda não: " + K.covReason(cov) + ".",
        n: cov ? (cov.complete ? "3 de 3 PDFs" : K.covReason(cov)) : "sem extrato", how: "baixa: falta o extrato, o saldo não fecha ou um PDF não confere com o próprio total impresso. Média: algo pesa (gastos sem categoria acima de R$ 1k, quase nada entrou). Alta: nada disso." };
    },
    resumo: (c) => (
      <div className="qgrid">
        <Section title={"o que pesa em " + K.mLabel(c.m)}><ConfidenceList m={c.m} /></Section>
        <Section title={"fechar " + K.mLabel(c.m)}><CloseChecklist m={c.m} /></Section>
        <Section title="documentos do mês">
          <div className="stack">{K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === c.m || (x.d.t === "fatura" && k === K.nextM(c.m)); }).map((x) => (
            <button key={x.d.id} type="button" className="docline" onClick={() => openDoc(x.d.id)}>{x.d.t === "extrato" ? "extrato " + K.mLabel(c.m) : "fatura que fecha " + K.dLabel(x.d.s.posting_date)}<span className={"mv-pill " + (x.r.ok ? "is-ok" : "is-warn")}>{x.r.ok ? "confere" : "não confere"}</span></button>))}</div>
        </Section>
      </div>
    ),
    meses: (c) => <CoverageMatrix current={c.m} onMonth={pick} />,
    lancamentos: (c) => ({ F: { ...monthRange(c.m), internal: true, sweep: true }, note: "tudo o que os PDFs do mês trouxeram, inclusive o CDB automático" }),
  },
  {
    id: "pendencias", group: "o mês", short: "o que falta fazer?", scope: "none",
    text: () => "O que falta fazer?",
    badge: () => inboxItems(null, loadDone()).length,
    answer: () => {
      const items = inboxItems(null, loadDone());
      return { figure: String(items.length), unit: items.length === 1 ? "pendência" : "pendências", tone: items.length ? "warn-t" : "pos",
        sentence: items.length ? items.slice(0, 3).map((i) => i.t).join("; ") + (items.length > 3 ? "; e mais " + (items.length - 3) + "." : ".") : "Nada: os PDFs estão em dia, todo gasto tem categoria e os documentos conferem.",
        n: "últimos 3 meses + o que já dá pra baixar", how: "junta o que precisa de você: PDFs que já fecharam e ainda não foram importados, gastos sem categoria nos últimos 3 meses e documentos que não conferem com o próprio total. 'Depois' esconde um item neste navegador." };
    },
    resumo: () => <div className="qgrid"><Section title="pede sua atenção"><Inbox m={null} /></Section><Section title="o que baixar"><PendingBox /></Section></div>,
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: { v: K.agg(m).dark } }))} series={[{ key: "v", label: "gastos sem categoria", role: "viz-warn" }]} current={c.m} onPick={(m) => showTx({ ...monthRange(m), dark: true })} />,
    lancamentos: () => ({ F: { preset: "tudo", dark: true }, sort: "valor", note: "todos os gastos sem categoria" }),
  },
  {
    id: "dias", group: "o mês", short: "em que dias eu gasto?", scope: "month",
    text: (c) => "Em que dias eu gastei em " + K.mLong(c.m) + "?",
    answer: (c) => {
      const per: Record<string, number> = {};
      for (const t of K.txOfMonth(c.m)) if (t.flow === "gasto") per[t.d] = (per[t.d] || 0) + K.spendOf(t);
      const top = Object.entries(per).sort((a, b) => b[1] - a[1])[0];
      const wd = weekdaySpend(lastMonths(c.m, 12).filter(complete)).sort((a, b) => b.v - a.v)[0];
      return { figure: top ? K.dShort(top[0]) : "—", unit: "dia de maior gasto", sentence: top ? "O dia mais caro foi " + K.dLabel(top[0]) + " (" + K.moneyK(top[1]) + ")." + (wd.v > 0 ? " Nos meses completos do último ano, " + WEEKDAYS[wd.i] + " é o dia da semana em que você mais gasta: " + K.moneyK(wd.v) + " em média." : "") : "Nenhum gasto em " + K.mLong(c.m) + ".",
        n: Object.keys(per).length + " dias com gasto", how: "gastos pela data do lançamento (cartão pela data da compra). A média por dia da semana divide o total de cada dia da semana pelo número de vezes que ele apareceu, só nos meses completos dos últimos 12 (com o extrato e as faturas)." };
    },
    resumo: (c) => <DaysUnit m={c.m} />,
    meses: (c) => <HBars rows={weekdaySpend(lastMonths(c.m, 12).filter(complete)).map((x) => ({ key: String(x.i), label: WEEKDAYS[x.i], v: x.v, sub: "média por " + WEEKDAYS[x.i] + ", meses completos dos últimos 12" }))} />,
    lancamentos: (c) => ({ F: { ...monthRange(c.m), flows: ["gasto"] }, sort: "valor" }),
  },
  {
    id: "fluxo", group: "o período", short: "de onde veio e pra onde foi?", scope: "period",
    text: (c) => "De onde veio e pra onde foi o dinheiro em " + c.periodLabel + "?",
    answer: (c) => {
      const rg = K.rangeAgg(c.from, c.to);
      return { figure: K.moneyK(rg.entrouP + rg.rendP), unit: "entrou em " + K.pl(rg.months.length, "mês", "meses"), tone: "pos",
        sentence: "Gastou " + K.moneyK(rg.gastou) + ", " + (rg.investLiq >= 0 ? "investiu " + K.moneyK(rg.investLiq) : K.moneyK(-rg.investLiq) + " voltaram dos investimentos") + (Math.abs(rg.emprestLiq) >= 1 ? ", " + (rg.emprestLiq >= 0 ? "emprestou " + K.moneyK(rg.emprestLiq) : "te devolveram " + K.moneyK(-rg.emprestLiq)) : "") + " e o saldo da conta " + (rg.saldoVar >= 0 ? "subiu " : "caiu ") + K.moneyK(Math.abs(rg.saldoVar)) + ".",
        n: K.pl(rg.months.length, "mês", "meses") + (rg.incomplete.length ? " · " + K.pl(rg.incomplete.length, "incompleto") : ""), how: "entrou = gastou + investiu + emprestou + quanto o saldo variou, somando os meses do período. O diagrama abre os gastos por grupo com o cartão pela data da compra; a diferença para o que a conta pagou de fatura aparece como 'fatura paga de compras anteriores' ou 'compras no cartão ainda não pagas'." };
    },
    resumo: (c) => <FlowSankey from={c.from} to={c.to} onLeaf={(mg, cc) => showTx({ preset: "custom", from: c.from, to: c.to, cats: [mg + "|" + cc] })} onFlow={(fl) => showTx({ preset: "custom", from: c.from, to: c.to, flows: fl, internal: true })} />,
    meses: (c) => {
      const ms = series24(c);
      return <MonthBars data={ms.map((m) => { const a = K.agg(m); return { m, values: { inc: a.entrouP + a.rendP, out: a.gastou, inv: Math.max(0, a.investLiq) }, faint: !hasExtrato(m) }; })}
        series={[{ key: "inc", label: "entrou", role: "viz-in" }, { key: "out", label: "gastou (conta + fatura paga)", role: "viz-out", stack: "s" }, { key: "inv", label: "investiu", role: "viz-inv", stack: "s" }]} current={c.m} onPick={pick}
        rate={{ values: ms.map((m) => K.agg(m).rate), label: "quanto sobrou do que entrou" }} />;
    },
    lancamentos: (c) => ({ F: { ...rangeOf(c), internal: true }, sort: "valor" }),
  },
  {
    id: "poupanca", group: "o período", short: "quanto eu guardo?", scope: "month",
    text: () => "Quanto eu guardo do que ganho?",
    answer: (c) => {
      const { months, n, span } = ago12(c.m);
      const inc = sum(months.map((m) => K.agg(m).entrouP + K.agg(m).rendP)), sav = sum(months.map((m) => K.agg(m).guardou));
      const rated = months.filter((m) => K.agg(m).rate != null);
      const best = rated.slice().sort((a, b) => (K.agg(b).rate as number) - (K.agg(a).rate as number))[0];
      const worst = rated.slice().sort((a, b) => (K.agg(a).rate as number) - (K.agg(b).rate as number))[0];
      return { figure: inc > 0 ? K.pct(sav / inc) : "—", unit: "do que entrou, " + n, tone: sav >= 0 ? "pos" : "neg",
        sentence: span + (sav >= 0 ? " sobraram " : " faltaram ") + K.moneyK(Math.abs(sav)) + (sav >= 0 ? " de " : ", com ") + K.moneyK(inc) + " que entraram." + (best ? " O melhor mês foi " + K.mLabel(best) + " (" + K.pct(K.agg(best).rate) + "); o pior, " + K.mLabel(worst) + " (" + K.pct(K.agg(worst).rate) + ")." : ""),
        n: n + (months.length > rated.length ? " · " + (months.length - rated.length) + " sem renda" : ""), how: "taxa = sobrou ÷ entrou, somando os meses com extrato dos 12 até o mês escolhido. Meses em que entrou menos de R$ 1k no Itaú ficam sem taxa própria, mas somam no total." };
    },
    resumo: (c) => {
      const years = [...new Set(K.months().filter((m) => m <= c.m).map((m) => m.slice(0, 4)))].reverse();
      return <Section title="por ano"><HBars unit="%" rows={years.map((y) => { const ms = K.months().filter((m) => m.startsWith(y) && m <= c.m && hasExtrato(m)); const inc = sum(ms.map((m) => K.agg(m).entrouP + K.agg(m).rendP)); const sav = sum(ms.map((m) => K.agg(m).guardou)); return { key: y, label: y, v: inc > 0 ? sav / inc : 0, role: "viz-hl", sub: "sobrou " + K.moneyK(sav) + " de " + K.moneyK(inc) + " · " + K.pl(ms.length, "mês", "meses") }; })} /></Section>;
    },
    meses: (c) => { const ms = series24(c); return <MonthBars data={ms.map((m) => ({ m, values: { v: K.agg(m).guardou } }))} series={[{ key: "v", label: "sobrou (R$)", role: "viz-hl" }]} signed current={c.m} onPick={pick} rate={{ values: ms.map((m) => K.agg(m).rate), label: "% do que entrou" }} />; },
    lancamentos: (c) => ({ F: { from: ago12(c.m).from, to: ago12(c.m).to, flows: INCOME_FLOWS, internal: true }, note: "o que entrou nos 12 meses" }),
  },
  {
    id: "custo", group: "o período", short: "quanto custa viver?", scope: "month",
    text: () => "Quanto custa viver por mês?",
    answer: (c) => {
      const ms = lastMonths(c.m, 12).filter(complete);
      if (!ms.length) return { figure: "—", unit: "por mês, o essencial", sentence: "Nenhum dos últimos 12 meses tem o extrato e as faturas do cartão; sem eles o gasto sai menor do que foi.", n: "0 meses completos", how: "precisa de meses com o extrato e as duas faturas." };
      const tot = ms.map((m) => sum(ESSENTIAL.map((g) => K.agg(m).byMega[g] || 0)));
      const rentFood = ms.map((m) => (K.agg(m).byMega.moradia || 0) + (K.agg(m).byMega.alimentacao || 0));
      return { figure: K.moneyK(median(tot)), unit: "por mês, o essencial (mediana)", tone: "neg",
        sentence: "Moradia, alimentação, contas da casa, saúde e transporte custaram entre " + K.moneyK(Math.min(...tot)) + " e " + K.moneyK(Math.max(...tot)) + " por mês; só aluguel e comida, no mínimo " + K.moneyK(Math.min(...rentFood)) + " e tipicamente " + K.moneyK(median(rentFood)) + ".",
        n: K.pl(ms.length, "mês completo", "meses completos") + " dos últimos 12", how: "soma dos grupos essenciais (moradia, alimentação, contas da casa, saúde, transporte) por mês, com o cartão pela data da compra e o vale-refeição incluído. Só entram meses com o extrato e as duas faturas do cartão: sem uma delas, parte das compras não aparece e o mês sai mais barato do que foi. Mediana: metade dos meses custou menos que isso." };
    },
    resumo: (c) => {
      const ms = lastMonths(c.m, 12).filter(complete);
      if (!ms.length) return <p className="dim small">nenhum mês completo nos últimos 12.</p>;
      return <Section title="mediana por mês, por grupo"><HBars rows={ESSENTIAL.map((g) => ({ key: g, label: K.megaLabel(g), v: median(ms.map((m) => K.agg(m).byMega[g] || 0)), sub: "de " + K.moneyK(Math.min(...ms.map((m) => K.agg(m).byMega[g] || 0))) + " a " + K.moneyK(Math.max(...ms.map((m) => K.agg(m).byMega[g] || 0))) }))} onPick={(g) => showTx({ from: ms[0] + "-01", to: K.monthEnd(c.m), megas: [g], comp: true })} /></Section>;
    },
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: Object.fromEntries(ESSENTIAL.map((g) => [g, K.agg(m).byMega[g] || 0])), faint: !complete(m) }) as MonthDatum)}
      series={ESSENTIAL.map((g, i) => ({ key: g, label: K.megaLabel(g), role: ["viz-out", "viz-warn", "viz-card", "viz-inv", "viz-base"][i], stack: "e" }))} current={c.m} onPick={pick} />,
    lancamentos: (c) => ({ F: { from: ago12(c.m).from, to: ago12(c.m).to, megas: ESSENTIAL, comp: true }, sort: "valor" }),
  },
  {
    id: "recorrentes", group: "o período", short: "o que pago todo mês?", scope: "month",
    text: () => "O que eu pago todo mês?",
    answer: (c) => {
      const r = recurring(c.m);
      const monthly = sum(r.items.map((e) => e.total)) / Math.max(1, r.months.length);
      return { figure: K.moneyK(monthly), unit: "por mês em gastos que se repetem", tone: "neg",
        sentence: r.items.length ? K.pl(r.items.length, "gasto aparece", "gastos aparecem") + " em pelo menos 4 dos últimos " + r.months.length + " meses completos. Os maiores: " + r.items.slice(0, 3).map((e) => e.label + " (" + K.moneyK(e.total / r.months.length) + "/mês)").join(", ") + "." : "Nenhum gasto se repete em 4 dos últimos 6 meses completos.",
        n: K.pl(r.items.length, "recorrente") + " · " + K.pl(r.months.length, "mês completo", "meses completos"), how: "agrupa os gastos pela descrição (sem datas e números do fim) e mantém os que aparecem em pelo menos 4 dos últimos 6 meses completos (com o extrato e as faturas). O valor por mês é o total desses meses dividido por quantos são." };
    },
    resumo: (c) => { const r = recurring(c.m); return r.items.length ? <HBars rows={r.items.slice(0, 20).map((e) => ({ key: e.key, label: e.label, v: e.total / r.months.length, sub: "em " + e.months.size + " de " + r.months.length + " meses · " + K.catLabel(e.mega, e.cat) }))} onPick={(k) => showTx({ preset: "tudo", q: k })} /> : <p className="dim small">nada se repete o bastante.</p>; },
    meses: (c) => { const r = recurring(c.m); const keys = new Set(r.items.map((e) => e.key)); return <MonthBars data={series24(c).map((m) => ({ m, values: { v: sum(K.txOfMonth(m).filter((t) => t.flow === "gasto" && keys.has(suggestPattern(t.ds))).map((t) => K.spendOf(t))) } }))} series={[{ key: "v", label: "gastos recorrentes", role: "viz-out" }]} current={c.m} onPick={pick} />; },
    lancamentos: (c) => ({ txs: recurring(c.m).items.flatMap((e) => e.txs), sort: "desc", note: "os gastos recorrentes dos últimos 6 meses completos" }),
  },
  {
    id: "cartao", group: "o período", short: "cartão, conta ou vale?", scope: "month",
    text: () => "Por onde sai o dinheiro: cartão, conta ou vale?",
    answer: (c) => {
      const ms = lastMonths(c.m, 12).filter(complete);
      const card = sum(ms.map((m) => K.agg(m).card)), bank = sum(ms.map((m) => K.agg(m).bank)), vale = sum(ms.map((m) => K.agg(m).vale)), tot = card + bank + vale;
      return { figure: tot > 0 ? K.pct(card / tot) : "—", unit: "dos gastos no cartão, meses completos",
        sentence: !ms.length ? "Nenhum mês completo nos últimos 12." : "Nos meses completos até " + K.mLabel(c.m) + ": " + K.moneyK(card) + " no cartão, " + K.moneyK(bank) + " direto da conta" + (vale ? " e " + K.moneyK(vale) + " no vale-refeição" : "") + ".",
        n: K.pl(ms.length, "mês completo", "meses completos") + " dos últimos 12", how: "gastos pela data da compra, separados pelo meio de pagamento, só em meses com as duas faturas do cartão (sem elas o cartão sairia menor). Transferências entre suas contas e pagamento de fatura não entram." };
    },
    resumo: (c) => { const ms = lastMonths(c.m, 12).filter(complete); const v = { card: sum(ms.map((m) => K.agg(m).card)), bank: sum(ms.map((m) => K.agg(m).bank)), vale: sum(ms.map((m) => K.agg(m).vale)) }; const tot = Math.max(1, v.card + v.bank + v.vale);
      return <HBars rows={[{ key: "cartao", label: "cartão", v: v.card, role: "viz-card", sub: K.pct(v.card / tot) }, { key: "conta", label: "conta", v: v.bank, role: "viz-out", sub: K.pct(v.bank / tot) }, { key: "vale", label: "vale-refeição", v: v.vale, role: "viz-inv", sub: K.pct(v.vale / tot) }].filter((r) => r.v)} onPick={(k) => showTx({ from: (ms[0] || c.m) + "-01", to: K.monthEnd(c.m), acc: [k], comp: true })} />; },
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: { card: K.agg(m).card, bank: K.agg(m).bank, vale: K.agg(m).vale } }))} series={[{ key: "card", label: "cartão", role: "viz-card", stack: "s" }, { key: "bank", label: "conta", role: "viz-out", stack: "s" }, { key: "vale", label: "vale", role: "viz-inv", stack: "s" }]} current={c.m} onPick={pick} />,
    lancamentos: (c) => ({ F: { from: ago12(c.m).from, to: ago12(c.m).to, comp: true }, sort: "valor" }),
  },
  {
    id: "entrou", group: "o período", short: "quanto entrou?", scope: "month",
    text: () => "Quanto dinheiro entrou?",
    answer: (c) => {
      const { months, n, span } = ago12(c.m);
      const inc = sum(months.map((m) => K.agg(m).entrouP + K.agg(m).rendP)), sal = sum(months.map((m) => (K.agg(m).flows.salario || 0) + K.agg(m).salaryOwn));
      return { figure: K.moneyK(inc), unit: "entrou em " + n, tone: "pos", sentence: span + " entraram " + K.moneyK(inc) + ", dos quais " + K.moneyK(sal) + " de salário (" + K.moneyK(sal / Math.max(1, months.length)) + " por mês em média).", n,
        how: "salário (inclusive o que chegou por PIX da sua outra conta perto do dia de pagamento), outras entradas e rendimento do CDB. Dinheiro voltando de investimentos não conta como entrada." };
    },
    resumo: (c) => {
      const years = [...new Set(K.months().filter((m) => m <= c.m).map((m) => m.slice(0, 4)))].reverse();
      return <Section title="por ano"><HBars rows={years.map((y) => { const ms = K.months().filter((m) => m.startsWith(y) && m <= c.m && hasExtrato(m)); return { key: y, label: y, v: sum(ms.map((m) => K.agg(m).entrouP + K.agg(m).rendP)), role: "viz-in", sub: "salário " + K.moneyK(sum(ms.map((m) => (K.agg(m).flows.salario || 0) + K.agg(m).salaryOwn))) + " · " + K.pl(ms.length, "mês", "meses") }; })} /></Section>;
    },
    meses: (c) => <MonthBars data={series24(c).map((m) => { const a = K.agg(m); return { m, values: { sal: (a.flows.salario || 0) + a.salaryOwn, out: (a.flows.renda_outra || 0) + (a.flows.estorno || 0), rend: a.rendP } }; })} series={[{ key: "sal", label: "salário", role: "viz-in", stack: "s" }, { key: "out", label: "outras entradas", role: "viz-card", stack: "s" }, { key: "rend", label: "rendimento do CDB", role: "viz-inv", stack: "s" }]} current={c.m} onPick={pick} />,
    lancamentos: (c) => ({ F: { from: ago12(c.m).from, to: ago12(c.m).to, flows: INCOME_FLOWS, internal: true } }),
  },
  {
    id: "investimentos", group: "o período", short: "quanto foi pra investimentos?", scope: "month",
    text: () => "Quanto foi pra investimentos?",
    answer: (c) => {
      const { months, n, span } = ago12(c.m);
      const foi = sum(months.map((m) => K.agg(m).investido)), voltou = sum(months.map((m) => K.agg(m).voltou + K.agg(m).ambIn));
      return { figure: K.moneyK(foi - voltou), unit: "líquido em " + n, tone: "inv", sentence: span + " foram " + K.moneyK(foi) + " pra cripto, corretora ou outra conta sua e voltaram " + K.moneyK(voltou) + ".", n,
        how: "o que saiu do Itaú pra cripto, corretora ou outra conta sua, menos o que voltou de lá. Não é patrimônio: o ofin não vê quanto vale o que está lá." };
    },
    resumo: (c) => {
      const years = [...new Set(K.months().filter((m) => m <= c.m).map((m) => m.slice(0, 4)))].reverse();
      return <div className="scrollx"><table className="tbl"><thead><tr><th>ano</th><th className="r">cripto</th><th className="r">corretora</th><th className="r">outra conta</th><th className="r">voltou</th><th className="r">líquido</th></tr></thead>
        <tbody>{years.map((y) => { const ms = K.months().filter((m) => m.startsWith(y) && m <= c.m && hasExtrato(m)); const f = (k: (a: ReturnType<typeof K.agg>) => number) => sum(ms.map((m) => k(K.agg(m)))); return <tr key={y}><td className="num">{y}</td><td className="r num">{K.moneyK(f((a) => a.cripto))}</td><td className="r num">{K.moneyK(f((a) => a.corretora))}</td><td className="r num">{K.moneyK(f((a) => a.contaSuaSaida))}</td><td className="r num pos">{K.moneyK(f((a) => a.voltou + a.ambIn))}</td><td className="r num inv">{K.moneyK(f((a) => a.investLiq))}</td></tr>; })}</tbody></table></div>;
    },
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: { foi: K.agg(m).investido, volta: -(K.agg(m).voltou + K.agg(m).ambIn) } }))} series={[{ key: "foi", label: "foi", role: "viz-inv" }, { key: "volta", label: "voltou", role: "viz-in" }]} signed current={c.m} onPick={pick} />,
    lancamentos: (c) => ({ F: { from: ago12(c.m).from, to: ago12(c.m).to, flows: INV_FLOWS, internal: true }, sort: "valor" }),
  },
  {
    id: "devem", group: "o período", short: "quanto me devem?", scope: "none",
    text: () => "Quanto me devem?",
    answer: () => {
      const open = K.loansOpen();
      const tot = sum(open.map((p) => p.open));
      return { figure: K.moneyK(tot), unit: "a receber", tone: tot ? "inv" : "", sentence: open.length ? open.map((p) => (p.who === "marcados como a receber" ? K.moneyK(p.open) + " em lançamentos marcados como a receber" : K.catLabel("emprestimo", p.who) + " deve " + K.moneyK(p.open)) + " (desde " + K.dLabel(p.since) + ")").join("; ") + "." : "Ninguém te deve nada.",
        n: K.pl(open.length, "pessoa"), how: "soma do que você emprestou (grupo 'empréstimos' ou lançamentos marcados como 'a receber') menos o que te devolveram, por pessoa." };
    },
    resumo: () => { const open = K.loansOpen(); return open.length ? <HBars rows={open.map((p) => ({ key: p.who, label: K.catLabel("emprestimo", p.who), v: p.open, role: "viz-inv", sub: "desde " + K.dLabel(p.since) }))} onPick={() => showTx({ preset: "tudo", flows: ["emprestou", "devolveram"], internal: true })} /> : <p className="dim small">nada a receber.</p>; },
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: { e: K.agg(m).emprestou, d: -K.agg(m).devolveram } }))} series={[{ key: "e", label: "emprestou", role: "viz-inv" }, { key: "d", label: "te devolveram", role: "viz-in" }]} signed current={c.m} onPick={pick} />,
    lancamentos: () => ({ F: { preset: "tudo", flows: ["emprestou", "devolveram"], internal: true } }),
  },
  {
    id: "saldo", group: "o período", short: "como está o saldo?", scope: "month",
    text: () => "Como está o saldo da conta?",
    answer: (c) => {
      const b = K.balance(c.m); const ser = K.balanceSeries();
      const last = ser.filter((p) => p.d <= K.monthEnd(c.m)).pop();
      return { figure: b && b.close != null ? K.moneyK(b.close) : last ? K.moneyK(last.v) : "—", unit: b && b.close != null ? "no Itaú no fim de " + K.mLabel(c.m) : last ? "no Itaú em " + K.dLabel(last.d) : "sem saldo",
        sentence: b && b.open != null && b.close != null ? "Começou o mês com " + K.moneyK(b.open) + " e terminou com " + K.moneyK(b.close) + (K.S.plan.floor ? "; o mínimo combinado é " + K.moneyK(K.S.plan.floor) + (b.close < K.S.plan.floor ? ", e ficou abaixo dele." : ".") : ".") : "Falta o extrato de " + K.mLong(c.m) + (last ? "; o último saldo conhecido antes do fim do mês é o de " + K.dLabel(last.d) + "." : "."),
        n: "saldo da conta + CDB automático, pelo extrato", how: "o saldo que o extrato imprime, somando a conta e o CDB automático (que guarda tudo acima de R$ 1). A linha usa os saldos diários do CDB que o extrato traz." };
    },
    resumo: (c) => <DateLine points={K.balanceSeries().filter((p) => p.d >= lastMonths(c.m, 24)[0] + "-01")} floor={K.S.plan.floor} onPick={pick}
      events={K.events().filter((e) => e.k === "investido" || e.k === "voltou" || e.k === "salario").map((e) => ({ d: e.d, v: e.v, k: e.k, label: ({ salario: "salário", investido: "foi pra investimentos", voltou: "voltou dos investimentos" } as Record<string, string>)[e.k] + " · " + e.t.ds }))} />,
    meses: (c) => <MonthBars data={series24(c).map((m) => ({ m, values: { v: K.agg(m).saldoVar } }))} series={[{ key: "v", label: "quanto o saldo mudou", role: "viz-hl" }]} signed current={c.m} onPick={pick} />,
    lancamentos: (c) => ({ F: { ...monthRange(c.m), acc: ["conta"], internal: true } }),
  },
];

export const byId = (id: string | undefined) => QUESTIONS.find((q) => q.id === id) || QUESTIONS[0];
export const GROUPS = [...new Set(QUESTIONS.map((q) => q.group))];

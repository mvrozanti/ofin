// The month sheet's pieces, ported from app.js/parts.js and now used inside question units.
import { useState } from "react";
import type { ReactNode } from "react";
import { K, showToast, useKernel } from "../store.ts";
import type { Filter } from "../kernel/types.ts";
import { Info, Popover } from "../ui/Popover.tsx";
import { openTx } from "../ledger/drawerStore.ts";
import { monthRange, openDoc, showTx } from "./go.ts";

export function Tile({ label, value, tone, sub, how, F }: { label: string; value: string; tone?: string; sub?: ReactNode; how: ReactNode; F?: Filter | null }) {
  return (
    <div className="tile">
      <div className="tile-l">{label} <Info>{how}{F ? <div><button type="button" className="mv-btn is-sm is-ghost" onClick={() => showTx(F)}>ver os lançamentos</button></div> : null}</Info></div>
      <div className={"tile-v num " + (tone || "")}>{value}</div>
      {sub ? <div className="tile-s">{sub}</div> : null}
    </div>
  );
}
const Op = ({ c }: { c: string }) => <span className="tile-op" aria-hidden="true">{c}</span>;

/** entrou = gastou + investiu (+ emprestou) + saldo da conta: the month's cash equation. */
export function MonthEquation({ m }: { m: string }) {
  useKernel();
  const a = K.agg(m), prev = K.agg(K.prevM(m));
  const r0 = monthRange(m);
  const inc = a.entrouP + a.rendP;
  const invBack = a.investLiq <= -0.005, loanBack = a.emprestLiq <= -0.005, back = a.voltou + a.ambIn;
  const pinc = prev.entrouP + prev.rendP;
  const delta = (cur: number, p: number) => p ? <span className={cur >= p ? "pos" : "neg"}>{(cur >= p ? "▲ " : "▼ ") + K.moneyK(Math.abs(cur - p)) + " vs " + K.mLabel(K.prevM(m))}</span> : null;
  const b = K.balance(m);
  if (!b) return null;
  const ok = b && b.open != null && b.close != null ? Math.abs(b.close - b.open - a.saldoVar) < 0.01 : null;
  const open = K.loansOpen(K.monthEnd(m));
  return (
    <div className="eq">
      <Tile label="entrou" value={K.money(inc)} tone="pos" sub={a.salaryOwn ? "inclui " + K.moneyK(a.salaryOwn) + " de salário por PIX da sua outra conta" : delta(inc, pinc)}
        how={"salário, outras entradas e rendimento do CDB que caíram na conta. Não conta o vai-e-vem automático do CDB nem dinheiro voltando dos investimentos (cripto, corretora, sua conta em outro banco): isso entra no 'investiu', descontando." + (a.salaryOwn ? " PIX da sua conta em outro banco perto do dia 15 ou do fim do mês, entre R$ 1k e R$ 7k, num mês sem salário por TED, contam como salário: " + K.money(a.salaryOwn) + "." : "")}
        F={{ ...r0, flows: ["salario", "salario_conta_sua", "renda_outra", "rendimento"], internal: true }} />
      <Op c="=" />
      <Tile label="gastou" value={K.money(a.gastou)} tone="neg" sub={"conta " + K.moneyK(a.gastoConta) + " + fatura paga " + K.moneyK(a.faturaPaga)}
        how={"o que saiu da conta pra gastar: débitos da conta (sem transferências entre suas contas e sem o CDB automático) + a fatura do cartão paga em " + K.mLabel(m) + " (" + K.money(a.faturaPaga) + "). As compras feitas no cartão em " + K.mLabel(m) + " (" + K.money(a.card) + ") entram quando a fatura delas for paga; o detalhe por categoria fica em 'pra onde foi o dinheiro'."}
        F={{ ...r0, flows: ["gasto", "fatura_paga"], internal: true, acc: ["conta"] }} />
      <Op c={invBack ? "−" : "+"} />
      <Tile label={invBack ? "voltou dos investimentos" : "investiu"} value={K.money(Math.abs(a.investLiq))} tone={invBack ? "pos" : "inv"} sub={back ? "foi " + K.moneyK(a.investido) + " · voltou " + K.moneyK(back) : "nada voltou"}
        how={"o que foi pra investimentos (cripto, corretora, sua conta em outro banco) menos o que voltou de lá." + (invBack ? " Em " + K.mLabel(m) + " voltou mais do que foi." : "")}
        F={{ ...r0, flows: ["cripto", "corretora", "conta_sua_saida", "voltou", "conta_sua_entrada"], internal: true }} />
      {a.emprestou || a.devolveram ? <>
        <Op c={loanBack ? "−" : "+"} />
        <Tile label={loanBack ? "te devolveram" : "emprestou"} value={K.money(Math.abs(a.emprestLiq))} tone={loanBack ? "pos" : "inv"} sub={open.length ? "a receber: " + open.map((p) => K.catLabel("emprestimo", p.who) + " " + K.moneyK(p.open)).join(", ") : "nada a receber"}
          how={"dinheiro que você emprestou em " + K.mLabel(m) + " menos o que te devolveram. Não é gasto: é dinheiro que alguém te deve."} F={{ ...r0, flows: ["emprestou", "devolveram"], internal: true }} />
      </> : null}
      <Op c="+" />
      <Tile label="saldo da conta" value={K.money(a.saldoVar, { sign: true })} tone={a.saldoVar >= 0 ? "pos" : "neg"}
        sub={b && b.open != null ? K.moneyK(b.open) + " → " + K.moneyK(b.close) + (ok ? " ✓ bate com o extrato" : ok === false ? " ✗ não bate" : "") : "sem extrato"}
        how={"entrou − gastou − investiu" + (a.emprestou || a.devolveram ? " − emprestou" : "") + (Math.abs(a.outrosInt) >= 0.01 ? " + outras movimentações entre contas (" + K.money(a.outrosInt) + ")" : "") + " = quanto o saldo da conta Itaú mudou (conta + CDB automático). Confere com o saldo inicial e final que o extrato imprime."} />
    </div>
  );
}

export function MonthAlerts({ m }: { m: string }) {
  useKernel();
  const a = K.agg(m);
  const out: ReactNode[] = [];
  if (a.ambIn >= 500) out.push(K.money(a.ambIn) + " chegaram por PIX da sua conta em outro banco. Contei como dinheiro voltando dos investimentos, não como renda.");
  const early = K.txOfMonth(m).filter((t) => t.m === "moradia" && t.cm !== m), prior = K.txOfComp(m).filter((t) => t.m === "moradia" && !t.d.startsWith(m));
  for (const t of early) out.push("o aluguel de " + K.mLabel(t.cm) + " (" + K.moneyK(-t.a) + ") foi pago adiantado em " + K.dShort(t.d) + ": sai do saldo de " + K.mLabel(m) + ", mas conta em moradia de " + K.mLabel(t.cm) + ".");
  for (const t of prior) out.push("o aluguel de " + K.mLabel(m) + " foi pago em " + K.dLabel(t.d) + ", no mês anterior: conta aqui em moradia, mas saiu do saldo de " + K.mLabel(t.d.slice(0, 7)) + ".");
  if (a.salaryOwn > 0) {
    const own = K.txOfMonth(m).filter((t) => t.flowP === "salario_conta_sua");
    const mid = own.some((t) => Math.abs(+t.d.slice(8) - 15) <= 2), end = own.some((t) => Math.abs(+t.d.slice(8) - 15) > 2);
    out.push(K.money(a.salaryOwn) + " chegaram por PIX da sua conta em outro banco perto " + (mid && end ? "do dia 15 e do fim do mês" : mid ? "do dia 15" : "do fim do mês") + ": contei como salário.");
  }
  if (!out.length) return null;
  return <div className="stack">{out.map((x, i) => <div key={i} className="notice"><span className="mv-dot" /><span>{x}</span></div>)}</div>;
}

export function PendingBox() {
  useKernel();
  const pend = K.pending();
  const now = pend.filter((p) => !p.later), later = pend.filter((p) => p.later);
  return (
    <div className="stack">
      <h4 className="eyebrow">{now.length ? "baixar agora (" + now.length + ")" : "nada pra baixar agora"}</h4>
      {now.map((p) => <div key={p.label} className="notice is-warn"><span className="mv-dot is-warn" /><span><b>{p.label}</b><br /><span className="dim">{p.why} · {p.where}</span></span></div>)}
      {later.length ? <div className="dim small">depois: {later.map((p) => p.label + " (" + p.why + ")").join(" · ")}</div> : null}
      <details className="small">
        <summary>como baixar e importar</summary>
        <ol className="steps">
          <li>extrato: site do Itaú → página inicial → box <b>documentos</b> (canto inferior direito) → <b>Extrato mensal consolidado</b> → mês fechado → PDF</li>
          <li>fatura: app do Itaú → <b>Cartões → Acessar faturas</b> → fatura fechada (pela data de fechamento, ~dia 14) → PDF</li>
          <li>salvar em <code>~/Documents/fin/</code></li>
          <li>rodar <code>bash ~/Projects/ofin/scripts/sync-import.sh</code> (pode rodar de novo à vontade: PDF que já entrou é ignorado)</li>
        </ol>
      </details>
    </div>
  );
}

export function loadDone(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem("ofin:inbox-done") || "[]")); } catch { return new Set(); } }
function saveDone(s: Set<string>) { try { localStorage.setItem("ofin:inbox-done", JSON.stringify([...s])); } catch { /* private mode */ } }

export interface InboxItem { id: string; w: number; t: string; b: string; acts: { label: string; run: () => void; primary?: boolean; pop?: ReactNode }[] }

export function inboxItems(m: string | null, done: Set<string>): InboxItem[] {
  const out: InboxItem[] = [];
  const seen = new Set<string>();
  const add = (o: InboxItem) => { if (!done.has(o.id) && !seen.has(o.id)) { seen.add(o.id); out.push(o); } };
  if (!m || m === K.closedMonth()) for (const p of K.pending().filter((x) => !x.later)) add({ id: "pend:" + p.label, w: 9e6, t: "baixar: " + p.label, b: p.why + " · " + p.where, acts: [{ label: "como baixar", run: () => {}, pop: <PendingBox /> }] });
  const months = m ? [m] : K.months().slice(-3);
  for (const mm of months) {
    const a = K.agg(mm);
    if (a.darkN) add({ id: "dark:" + mm, w: a.dark, t: K.pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " em " + K.mLabel(mm) + " (" + K.moneyK(a.dark) + ")", b: a.uncategorizedTx.slice(0, 3).map((t) => t.ds + " " + K.moneyK(K.spendOf(t))).join(" · "),
      acts: [{ label: "categorizar", primary: true, run: () => openTx(a.uncategorizedTx[0].id) }, ...(a.darkN > 1 ? [{ label: "ver todos", run: () => showTx({ ...monthRange(mm), dark: true }) }] : [])] });
    const docBad = K.docStatus().filter((x) => !x.r.ok && ((x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === mm || (x.d.t === "fatura" && (x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === K.nextM(mm))));
    for (const x of docBad) add({ id: "rec:" + x.d.i, w: 5e6, t: (x.d.t === "extrato" ? "o extrato de " + K.mLabel(mm) : "a fatura que fechou em " + K.dLabel(x.d.s.posting_date)) + " não confere", b: x.r.bad.map((r) => r.label + ": dif. " + K.money(r.diff)).join(" · "), acts: [{ label: "conferir", primary: true, run: () => openDoc(x.d.id) }] });
  }
  return out.sort((a, b) => b.w - a.w);
}

export function Inbox({ m, limit }: { m: string | null; limit?: number }) {
  useKernel();
  const [done, setDone] = useState(loadDone);
  const items = inboxItems(m, done);
  const later = (id: string) => { const s = new Set(done); s.add(id); setDone(s); saveDone(s); K.emit("inbox"); };
  if (!items.length) return <div className="notice"><span className="mv-dot is-ok" /><span>nada pendente{m ? " em " + K.mLabel(m) : ""}.</span></div>;
  return (
    <div className="inbox">
      {items.slice(0, limit || items.length).map((it) => (
        <article key={it.id} className="inbox-item">
          <div className="grow"><div className="inbox-t">{it.t}</div><div className="dim small">{it.b}</div></div>
          <div className="row">
            {it.acts.map((a) => a.pop ? <Popover key={a.label} label={a.label} className="mv-btn is-sm">{a.pop}</Popover> :
              <button key={a.label} type="button" className={"mv-btn is-sm" + (a.primary ? " is-primary" : "")} onClick={a.run}>{a.label}</button>)}
            <button type="button" className="mv-btn is-sm is-ghost" onClick={() => later(it.id)}>depois</button>
          </div>
        </article>
      ))}
      {done.size ? <button type="button" className="mv-btn is-sm is-ghost" onClick={() => { setDone(new Set()); saveDone(new Set()); K.emit("inbox"); }}>mostrar os adiados ({done.size})</button> : null}
    </div>
  );
}

export function CloseChecklist({ m }: { m: string }) {
  useKernel();
  const c = K.monthCov(m), a = K.agg(m), closed = K.S.closed.has(m), wf = K.waterfall(m), na = c && c.card === "na";
  const docs = K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === m || (x.d.t === "fatura" && k === K.nextM(m)); });
  const steps = [
    { done: !!(c && c.complete), t: c && c.complete ? (na ? "o extrato está no ofin · sem fatura de cartão nesse período" : "extrato e as duas faturas estão no ofin") : "baixar: " + (c ? c.miss.map((x) => x.k === "extrato" ? "extrato de " + K.mLabel(x.m) : "fatura que fecha em " + K.mLabel(x.m)).join(", ") : "extrato"),
      act: c && !c.complete ? <Popover label="como" className="mv-btn is-sm is-ghost"><PendingBox /></Popover> : null },
    { done: !a.darkN, t: a.darkN ? K.pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " (" + K.moneyK(a.dark) + ")" : "todo gasto tem categoria", act: a.darkN ? <button type="button" className="mv-btn is-sm" onClick={() => openTx(a.uncategorizedTx[0].id)}>categorizar</button> : null },
    { done: docs.length > 0 && docs.every((x) => x.r.ok), t: !docs.length ? "nenhum PDF de " + K.mLabel(m) + " ainda" : docs.some((x) => !x.r.ok) ? K.pl(docs.filter((x) => !x.r.ok).length, "documento não confere", "documentos não conferem") + " com o PDF" : "os PDFs do mês conferem",
      act: docs.some((x) => !x.r.ok) ? <button type="button" className="mv-btn is-sm is-ghost" onClick={() => openDoc((docs.find((x) => !x.r.ok) as { d: { id: string } }).d.id)}>abrir</button> : null },
    { done: wf.residual === 0, t: wf.residual === 0 ? "o mês fecha com o saldo do extrato" : wf.residual == null ? "sem extrato, não dá pra conferir o saldo" : "o mês não fecha com o saldo do extrato (diferença de " + K.money(wf.residual) + ")", act: null },
  ];
  const all = steps.every((s) => s.done);
  const toggle = async (close: boolean) => { const r = await K.closeMonth(m, close, close && !all); if (r.ok) showToast(K.mLabel(m) + (close ? " fechado" : " reaberto")); else showToast(r.why || "erro", "err"); };
  return (
    <div className="stack">
      {steps.map((s, i) => (
        <div key={i} className={"check-step" + (s.done ? " is-done" : "")}>
          <span className={"mv-dot " + (s.done ? "is-ok" : "is-warn")} />
          <span className="grow">{s.t}</span>
          {s.act}
        </div>
      ))}
      <div className="row">
        {closed ? <><span className="mv-pill is-ok">{K.S.caveat.has(m) ? "fechado com ressalva" : "fechado"}</span><button type="button" className="mv-btn is-sm is-ghost" disabled={K.S.lock} onClick={() => toggle(false)}>reabrir</button></>
          : <button type="button" className={"mv-btn is-sm" + (all ? " is-primary" : "")} disabled={K.S.lock} onClick={() => toggle(true)}>{all ? "fechar o mês" : "fechar com ressalva"}</button>}
      </div>
    </div>
  );
}

export function ConfidenceList({ m }: { m: string }) {
  useKernel();
  const c = K.confidence(m);
  const tone = { err: "is-down", warn: "is-warn", info: "" } as const;
  return (
    <div className="stack">
      {c.issues.length ? c.issues.map((i) => <div key={i.k} className={"notice" + (i.sev === "err" ? " is-err" : i.sev === "warn" ? " is-warn" : "")}><span className={"mv-dot " + tone[i.sev]} /><span>{i.t}</span></div>)
        : <div className="notice"><span className="mv-dot is-ok" /><span>extrato, as duas faturas e o saldo do mês conferem</span></div>}
    </div>
  );
}

export function CoverageMatrix({ current, onMonth }: { current?: string; onMonth?: (m: string) => void }) {
  useKernel();
  const cov = K.coverage();
  if (!cov.months.length) return <div className="mv-empty">nenhum extrato importado ainda</div>;
  const years: Record<string, typeof cov.months> = {};
  for (const c of cov.months) (years[c.month.slice(0, 4)] = years[c.month.slice(0, 4)] || []).push(c);
  const dot = (ok: boolean | "na", label: string) => <i className={"cov-d " + (ok === "na" ? "na" : ok ? "ok" : "miss")} title={ok === "na" ? "sem fatura de cartão nesse período" : label + (ok ? ": tem" : ": falta")} />;
  return (
    <div className="cov">
      <div className="mv-legend"><span>{dot(true, "PDF")}<b>tem</b></span><span>{dot(false, "PDF")}<b>falta</b></span><span>{dot("na", "")}<b>sem cartão ainda</b></span><span>cada mês: extrato · fatura que fecha no mês · fatura que fecha no mês seguinte</span></div>
      {Object.keys(years).sort().reverse().map((y) => (
        <div key={y} className="cov-y">
          <div className="cov-yl num">{y}</div>
          <div className="cov-row">
            {years[y].map((c) => {
              const has = (k: string): boolean | "na" => (c.card === "na" && k !== "extrato" ? "na" : !c.miss.some((x) => x.k === k));
              return (
                <button key={c.month} type="button" className={"cov-cell" + (c.card === "na" ? " is-na" : c.complete ? " is-ok" : "") + (current === c.month ? " is-current" : "")}
                  title={K.mLong(c.month) + (c.complete ? ": completo" : ": " + K.covReason(c))} onClick={() => onMonth && onMonth(c.month)}>
                  <span className="cov-m">{K.mLabel(c.month).slice(0, 3)}</span>
                  <span className="cov-dots">{dot(has("extrato"), "extrato")}{dot(has("fatura_mes"), "fatura do mês")}{dot(has("fatura_seguinte"), "fatura seguinte")}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const SRC: Record<string, string> = { btg: "BTG", itau: "Itaú", nubank: "Nubank", inter: "Inter", xp: "XP", binance: "Binance", rico: "Rico", c6: "C6" };
const srcName = (x: string) => SRC[x] || String(x || "").toUpperCase();

function PlanBar({ real, plan, tone }: { real: number | null; plan: number | null; tone: string }) {
  return <span className="plan-bar">{plan ? <><i className={tone} style={{ width: Math.min(100, (Math.max(0, real || 0) / plan) * 100 / 1.4) + "%" }} /><span className="plan-mark" style={{ left: 100 / 1.4 + "%" }} /></> : null}</span>;
}

export function PlanRows({ m }: { m: string }) {
  useKernel();
  const a = K.agg(m), b = K.balance(m), pl = K.S.plan;
  const rent = -K.txOfComp(m).filter((t) => t.m === "moradia" && t.c === "aluguel").reduce((s, t) => s + t.a, 0);
  const guardado = b && b.open != null && b.close != null ? b.close - b.open : null;
  const rows = [
    { k: "btc", label: "investimentos (cripto, corretora, outro banco)", plan: pl.btc, real: a.investLiq as number | null, note: "o que foi pra investimentos menos o que voltou", inv: false },
    { k: "cdb", label: "CDB", plan: pl.cdb, real: guardado, note: "quanto o saldo do Itaú mudou no mês", inv: false },
    { k: "rent", label: "aluguel", plan: pl.rent, real: rent as number | null, note: rent ? "o aluguel de " + K.mLabel(m) + ", mesmo se pago adiantado no fim do mês anterior" : "nenhum aluguel de " + K.mLabel(m) + " passou pelo Itaú", inv: true },
  ];
  const latest = m === K.closedMonth();
  const exM = [...K.coverage().ex.keys()].sort().pop();
  const lb = exM ? K.balance(exM) : null;
  const itau = lb && lb.close != null ? lb.close : null;
  const snaps = K.S.snaps;
  const total = (itau || 0) + snaps.reduce((x, s) => x + s.v, 0);
  const held = latest ? total : b ? b.close : null;
  const floorOk = pl.floor && held != null ? held >= pl.floor : null;
  const back = a.voltou + a.ambIn;
  return (
    <div className="plan">
      {rows.map((r) => {
        const ok = r.plan ? (r.inv ? (r.real || 0) <= r.plan * 1.05 : (r.real || 0) >= r.plan * 0.95) : true;
        return (
          <div key={r.k} className="plan-row">
            <div className="plan-l"><b>{r.label}</b><span className="dim small">{r.note}</span></div>
            <PlanBar real={r.real} plan={r.plan} tone={ok ? "viz-in" : "viz-warn"} />
            <div className="num plan-v">{K.moneyK(r.real)}<span className="dim">{r.plan ? " / " + K.moneyK(r.plan) : " · sem meta"}</span></div>
          </div>
        );
      })}
      {latest ? (
        <div className="plan-row">
          <div className="plan-l"><b>dinheiro disponível</b><span className="dim small">{[itau != null && lb ? K.moneyK(itau) + " no Itaú (extrato de " + K.dShort(lb.closeDate) + ")" : null, ...snaps.map((s) => K.moneyK(s.v) + " no " + (s.asset ? s.asset + " do " : "") + srcName(s.source) + " (você informou em " + K.dShort(s.d) + ")")].filter(Boolean).join(" + ")}{snaps.length ? " = " + K.moneyK(total) : ""}{pl.floor ? " · saldo mínimo " + K.moneyK(pl.floor) : ""}</span></div>
          <PlanBar real={total} plan={pl.floor} tone={floorOk === false ? "viz-out" : "viz-in"} />
          <div className={"num plan-v" + (floorOk === false ? " neg" : "")}>{K.moneyK(total)}<span className="dim">{pl.floor ? " / " + K.moneyK(pl.floor) : " · sem meta"}</span></div>
        </div>
      ) : (
        <div className="plan-row">
          <div className="plan-l"><b>saldo mínimo</b><span className="dim small">{pl.floor ? "saldo do Itaú no fim do mês; meta: nunca abaixo de " + K.moneyK(pl.floor) : "saldo do Itaú no fim do mês"}</span></div>
          <PlanBar real={b ? b.close : 0} plan={pl.floor} tone={floorOk === false ? "viz-out" : "viz-in"} />
          <div className={"num plan-v" + (floorOk === false ? " neg" : "")}>{K.moneyK(b ? b.close : null)}<span className="dim">{pl.floor ? " / " + K.moneyK(pl.floor) : " · sem meta"}</span></div>
        </div>
      )}
      {latest ? <SnapEdit /> : null}
      <div className="notice"><span className={"mv-dot " + (back > 0 ? "is-warn" : "is-ok")} /><span>{back > 0 ? K.moneyK(back) + " voltaram dos investimentos em " + K.mLabel(m) + "." : "nada voltou dos investimentos em " + K.mLabel(m) + "."}</span></div>
      {[pl.cdb, pl.btc, pl.rent, pl.floor].some((x) => x == null) ? <div className="dim small">metas sem valor ficam sem barra: defina em 'editar metas'.</div> : null}
    </div>
  );
}

function SnapEdit() {
  const cur = K.S.snaps.find((x) => x.source === "btg") || { source: "btg", asset: "CDB", v: null as number | null };
  const [v, setV] = useState(cur.v != null && !K.S.hide ? cur.v.toFixed(2) : "");
  const [d, setD] = useState(K.S.today);
  const save = async () => {
    if (v.trim() === "" || !(+v >= 0)) { showToast("escreva quanto tem no BTG", "warn"); return; }
    const r = await K.saveSnapshot({ source: cur.source, asset: cur.asset, value_brl: v.trim(), taken_at: d });
    if (r.ok) showToast("saldo do BTG atualizado"); else showToast(r.why || "erro", "err");
  };
  return (
    <details className="small">
      <summary>atualizar BTG</summary>
      <div className="row" style={{ marginTop: 8 }}>
        <label className="check">valor R$ <input className="mv-input is-sm" type="number" step="0.01" min="0" value={v} onChange={(e) => setV(e.target.value)} aria-label="valor no BTG" /></label>
        <label className="check">em <input className="mv-input is-sm" type="date" value={d} onChange={(e) => setD(e.target.value)} aria-label="data do valor" /></label>
        <button type="button" className="mv-btn is-sm is-primary" disabled={K.S.lock} onClick={save}>salvar</button>
      </div>
    </details>
  );
}

export function PlanSettings() {
  useKernel();
  const pl = K.S.plan;
  const f = (k: "btc" | "cdb" | "rent" | "floor" | "fireMonthly", l: string) => (
    <label className="mv-field" key={k}><span className="mv-label">{l}</span>
      <input className="mv-input is-sm" type="number" step={100} min={0} placeholder="sem meta" defaultValue={pl[k] == null ? "" : String(pl[k])}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        onBlur={async (e) => { const val = e.target.value === "" ? null : +e.target.value; if (val === (pl[k] ?? null)) return; const r = await K.savePlan({ [k]: val }); if (r.ok) showToast("meta salva"); else showToast(r.why || "erro", "err"); }} disabled={K.S.lock} />
    </label>
  );
  return <div className="plan-settings">{f("btc", "investir por mês")}{f("cdb", "CDB por mês")}{f("rent", "aluguel")}{f("floor", "saldo mínimo")}{f("fireMonthly", "custo de vida por mês")}</div>;
}

export function Paychecks({ m, withGoal }: { m: string; withGoal: boolean }) {
  useKernel();
  const pl = K.S.plan;
  const pays = K.txOfMonth(m).filter((t) => (t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000);
  if (!pays.length) return <p className="dim small">nenhum salário acima de R$ 1.000 em {K.mLabel(m)}.</p>;
  return (
    <div className="pays">
      {pays.map((t) => {
        const end = new Date(Date.parse(t.d) + 5 * 864e5).toISOString().slice(0, 10);
        const w = K.TX.filter((x) => x.d >= t.d && x.d <= end && x.id !== t.id);
        const inv = -w.filter((x) => ["cripto", "corretora", "conta_sua_saida"].includes(x.flowP)).reduce((s, x) => s + x.a, 0);
        const gasto = w.filter((x) => x.flow === "gasto").reduce((s, x) => s + K.spendOf(x), 0);
        const goal = withGoal && pl.btc ? pl.btc / Math.max(1, pays.length) : null;
        return (
          <button key={t.id} type="button" className="pay" onClick={() => openTx(t.id)}>
            <span className="num">dia {t.d.slice(8)} <b className="pos">{K.moneyK(t.a)}</b></span>
            <span className="pay-split"><i className="viz-inv" style={{ flex: Math.max(0.01, inv) }} /><i className="viz-out" style={{ flex: Math.max(0.01, gasto) }} /><i className="viz-muted" style={{ flex: Math.max(0.01, t.a - inv - gasto) }} /></span>
            <span className="small">nos 5 dias seguintes: investiu <b className="inv">{K.moneyK(inv)}</b>{goal == null ? "" : " (meta " + K.moneyK(goal) + (inv >= goal * 0.9 ? " ✓" : "") + ")"} · gastou {K.moneyK(gasto)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MonthPivot({ months, onCell }: { months: string[]; onCell: (m: string, mega: string) => void }) {
  useKernel();
  const groups: Record<string, number> = {};
  for (const m of months) for (const [k, v] of Object.entries(K.agg(m).byMega)) groups[k] = (groups[k] || 0) + v;
  const rows = Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const max = Math.max(1, ...months.flatMap((m) => rows.map((r) => K.agg(m).byMega[r] || 0)));
  const cell = (v: number) => (v ? K.moneyK(v).replace("R$ ", "") : "");
  const sumRow = (l: string, f: (m: string) => number, cls: string) => (
    <tr className="pivot-sum"><td>{l}</td>{months.map((m) => <td key={m} className={"r num " + cls}>{K.moneyK(f(m)).replace("R$ ", "")}</td>)}<td className="r num">{K.moneyK(months.reduce((s, m) => s + f(m), 0))}</td></tr>
  );
  return (
    <div className="scrollx">
      <table className="tbl pivot">
        <thead><tr><th>grupo</th>{months.map((m) => { const c = K.monthCov(m); return <th key={m} className={"r" + (c && !c.complete ? " is-incomplete" : "")} title={c && !c.complete ? K.covReason(c) : ""}>{K.mLabel(m).replace("/20", "/")}</th>; })}<th className="r">total</th></tr></thead>
        <tbody>
          {sumRow("entrou", (m) => K.agg(m).entrouP + K.agg(m).rendP, "pos")}
          {sumRow("investiu (foi − voltou)", (m) => K.agg(m).investLiq, "inv")}
          {rows.map((r) => (
            <tr key={r} className={["pix_out", "transferencia", "outros"].includes(r) ? "pivot-dark" : ""}>
              <td>{K.megaLabel(r)}</td>
              {months.map((m) => { const v = K.agg(m).byMega[r] || 0; return <td key={m} className="r num pivot-c" style={{ ["--a" as string]: (Math.max(0, v) / max).toFixed(3) }} tabIndex={0} onClick={() => onCell(m, r)} onKeyDown={(e) => { if (e.key === "Enter") onCell(m, r); }}>{cell(v)}</td>; })}
              <td className="r num">{K.moneyK(groups[r])}</td>
            </tr>
          ))}
          {sumRow("gastos por categoria (cartão pela data da compra)", (m) => K.agg(m).spend, "neg")}
          {months.some((m) => K.agg(m).vale) ? sumRow("… destes, pagos com o vale-refeição", (m) => K.agg(m).vale, "neg") : null}
          {sumRow("saiu da conta pra gastar (cartão quando a fatura foi paga)", (m) => K.agg(m).gastou, "neg")}
          {sumRow("diferença: cartão pago × comprado", (m) => K.agg(m).gastou - (K.agg(m).spend - K.agg(m).vale), "")}
          {sumRow("sobrou", (m) => K.agg(m).guardou, "")}
        </tbody>
      </table>
    </div>
  );
}

import { useEffect, useMemo } from "react";
import { K, useKernel } from "../store.ts";
import { PRESETS } from "../kernel/kernel.ts";
import { navigate, setParam, useRoute } from "../router.ts";
import { Icon } from "../shell/icons.tsx";
import { Info } from "../ui/Popover.tsx";
import { TxTable } from "../ui/TxTable.tsx";
import { GROUPS, QUESTIONS, byId } from "./registry.tsx";
import type { Ctx, Question } from "./registry.tsx";
import { presetLabel, showTx, viewMonth } from "./go.ts";
import "./questions.css";

type View = "resumo" | "meses" | "lancamentos";
const VIEWS: [View, string][] = [["resumo", "resposta"], ["meses", "mês a mês"], ["lancamentos", "lançamentos"]];
const PERIODS = PRESETS.filter((p) => p.k !== "custom");

function readView(): Record<string, View> { try { return JSON.parse(localStorage.getItem("ofin:views") || "{}"); } catch { return {}; } }
function writeView(id: string, v: View) { const all = readView(); all[id] = v; try { localStorage.setItem("ofin:views", JSON.stringify(all)); } catch { /* private mode */ } }

export default function QuestionsSection() {
  useKernel();
  const route = useRoute();
  const q = byId(route.parts[0]);
  const months = K.closedMonths();
  const latest = K.closedMonth() as string;
  const m = route.q.get("m") && months.includes(route.q.get("m") as string) ? (route.q.get("m") as string) : latest;
  const period = route.q.get("p") || "12m";
  const view: View = (route.q.get("v") as View) || readView()[q.id] || "resumo";
  const pr = K.presetRange(period, m);
  const ctx: Ctx = { m, from: pr.from, to: pr.to || K.monthEnd(latest), periodLabel: period === "mes" ? K.mLong(m) : period === "tudo" ? "todo o histórico" : pr.label, months };

  useEffect(() => { viewMonth(m); }, [m]);
  // On a phone the list is one scrolling row: keep the open question in sight.
  useEffect(() => { document.querySelector(".qs-item.is-on")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [q.id]);

  const openQ = (next: Question) => {
    const qs = new URLSearchParams();
    if (route.q.get("m")) qs.set("m", m);
    if (route.q.get("p")) qs.set("p", period);
    const s = qs.toString();
    navigate("/perguntas/" + next.id + (s ? "?" + s : ""));
  };
  const setView = (v: View) => { writeView(q.id, v); setParam("v", v); };
  const stepMonth = (d: number) => { const i = months.indexOf(m) + d; if (i >= 0 && i < months.length) setParam("m", months[i]); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && el.closest && el.closest("input,textarea,select,.drawer.is-open")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = QUESTIONS.indexOf(q);
      if (e.key === "j" && i < QUESTIONS.length - 1) openQ(QUESTIONS[i + 1]);
      else if (e.key === "k" && i > 0) openQ(QUESTIONS[i - 1]);
      else if (e.key === "ArrowLeft" && q.scope !== "none") stepMonth(-1);
      else if (e.key === "ArrowRight" && q.scope !== "none") stepMonth(1);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const ans = useMemo(() => q.answer(ctx), [q, ctx.m, ctx.from, ctx.to, K.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const tx = view === "lancamentos" ? q.lancamentos(ctx) : null;
  const txs = tx ? (tx.txs || K.filter(K.TX, tx.F || {})) : [];

  return (
    <div className="qs">
      <aside className="qs-list" aria-label="perguntas">
        {GROUPS.map((g) => (
          <div key={g} className="qs-group">
            <div className="eyebrow qs-gl">{g}</div>
            {QUESTIONS.filter((x) => x.group === g).map((x) => {
              const n = x.badge ? x.badge() : 0;
              return (
                <button key={x.id} type="button" className={"qs-item" + (x.id === q.id ? " is-on" : "")} aria-current={x.id === q.id ? "true" : undefined} onClick={() => openQ(x)}>
                  <span className="grow">{x.short}</span>{n ? <span className="qs-n num">{n}</span> : null}
                </button>
              );
            })}
          </div>
        ))}
        <div className="qs-keys dim xs">j / k: pergunta · ← / →: mês</div>
      </aside>

      <article className="qcard" aria-labelledby="qtitle">
        <header className="qcard-h">
          <div className="qcard-titles">
            <div className="eyebrow">{q.group}</div>
            <h2 id="qtitle" className="qcard-q">{q.text(ctx)}</h2>
          </div>
          <div className="qcard-ctl">
            {q.scope !== "none" ? (
              <div className="mstep" role="group" aria-label="mês">
                <button type="button" className="mv-btn is-icon is-ghost" aria-label="mês anterior" disabled={months.indexOf(m) <= 0} onClick={() => stepMonth(-1)}><Icon name="prev" /></button>
                <select className="mv-input is-sm mstep-sel" aria-label="escolher mês" value={m} onChange={(e) => setParam("m", e.target.value)}>
                  {months.slice().reverse().map((x) => { const c = K.monthCov(x); return <option key={x} value={x}>{K.mLabel(x)}{c && c.miss.some((y) => y.k === "extrato") ? " (sem extrato)" : c && !c.complete ? " (cartão incompleto)" : ""}</option>; })}
                </select>
                <button type="button" className="mv-btn is-icon is-ghost" aria-label="próximo mês" disabled={m === latest} onClick={() => stepMonth(1)}><Icon name="next" /></button>
              </div>
            ) : null}
            <div className="lens" role="tablist" aria-label="como ver">
              {VIEWS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={"lens-b" + (view === k ? " is-on" : "")} onClick={() => setView(k)}>{l}</button>)}
            </div>
          </div>
        </header>
        {q.scope === "period" ? (
          <div className="mv-chips qcard-period" role="group" aria-label="período">
            {PERIODS.map((p) => <button key={p.k} type="button" className="mv-chip is-sm" aria-pressed={period === p.k} onClick={() => setParam("p", p.k)}>{presetLabel(p, m)}</button>)}
            <span className="dim small qcard-pl">{pr.label}</span>
          </div>
        ) : null}

        <div className="qlead">
          <div className="qfig"><span className={"qfig-v num " + (ans.tone || "")}>{ans.figure}</span><span className="qfig-u">{ans.unit}</span></div>
          <div className="qans">
            <p className="qans-s">{ans.sentence}</p>
            <p className="qans-n dim small"><span>{ans.n}</span> <Info>{ans.how}</Info></p>
          </div>
        </div>

        <div className="qbody enter" key={q.id + view + m + period}>
          {view === "resumo" ? q.resumo(ctx) : view === "meses" ? q.meses(ctx) : (
            <div className="stack">
              <div className="row">
                <span className="dim small grow">{tx && tx.note ? tx.note + " · " : ""}{K.pl(txs.length, "lançamento")}</span>
                {tx && tx.F ? <button type="button" className="mv-btn is-sm" onClick={() => showTx(tx.F as NonNullable<typeof tx.F>)}>abrir em Lançamentos</button> : null}
              </div>
              <TxTable key={q.id + m + period} txs={txs} pageSize={30} select initialSort={tx && tx.sort ? tx.sort : "data"} />
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

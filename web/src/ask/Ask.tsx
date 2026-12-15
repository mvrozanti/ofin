import { useEffect, useRef, useState } from "react";
import { K, useKernel } from "../store.ts";
import { Icon } from "../shell/icons.tsx";
import { query, schemaText } from "../sql/db.ts";
import type { QueryResult } from "../sql/db.ts";
import { ResultView, fmtCell } from "../sql/Result.tsx";
import "./ask.css";

interface Turn {
  id: number;
  q: string;
  status: "pensando" | "rodando" | "resumindo" | "pronto" | "erro";
  why?: string;
  sql?: string | null;
  result?: QueryResult | null;
  answer?: string;
  error?: string;
}

const KEY = "ofin:ask:turns";
const load = (): Turn[] => { try { return (JSON.parse(localStorage.getItem(KEY) || "[]") as Turn[]).map((t) => ({ ...t, status: t.status === "pronto" || t.status === "erro" ? t.status : "erro", error: t.status === "pronto" || t.status === "erro" ? t.error : "interrompido" })); } catch { return []; } };
const save = (ts: Turn[]) => { try { localStorage.setItem(KEY, JSON.stringify(ts.slice(-30).map((t) => ({ ...t, result: t.result ? { ...t.result, rows: t.result.rows.slice(0, 200) } : t.result })))); } catch { /* full or private */ } };

const suggestions = () => [
  "quanto gastei com delivery em " + (K.closedMonth() || K.S.today).slice(0, 4) + ", mês a mês?",
  "qual foi o mês em que mais sobrou dinheiro?",
  "quanto paguei de aluguel por ano?",
  "quais os 10 maiores gastos dos últimos 3 meses?",
  "quanto foi pra cripto em cada ano?",
];

async function ask(body: Record<string, unknown>): Promise<{ ok: boolean; sql?: string | null; text?: string; why?: string }> {
  try {
    const r = await fetch("/api/ask", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, why: (d && (d.detail || d.error)) || "o servidor respondeu " + r.status };
    return { ok: true, ...d };
  } catch {
    return { ok: false, why: "sem conexão com o servidor" };
  }
}

/** The server refuses more than 12,000 characters of rows; a wide result sends fewer of them. */
const SAMPLE_MAX = 11_000;
/** Claude's sentence carries real amounts, so discreet mode masks them here. */
const masked = (s: string) => (K.S.hide ? s.replace(/R\$\s?[\d.,]*\d(\s?(mil|milh(ão|ões)|k)\b)?/g, "R$ •••") : s);

function sample(r: QueryResult) {
  const head = r.columns.join(" | ");
  const rows = r.rows.slice(0, 60).map((row) => row.map((v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : v === null ? "" : String(v)).slice(0, 80)).join(" | "));
  let size = head.length, keep = 0;
  while (keep < rows.length && size + rows[keep].length + 1 <= SAMPLE_MAX) { size += rows[keep].length + 1; keep++; }
  return head + "\n" + rows.slice(0, keep).join("\n") + (r.rows.length > keep ? "\n… (" + r.rows.length + " linhas no total)" : "");
}

export default function Ask() {
  useKernel();
  const [turns, setTurns] = useState<Turn[]>(load);
  const [text, setText] = useState("");
  const busy = turns.some((t) => !["pronto", "erro"].includes(t.status));
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { save(turns); }, [turns]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns.length]);

  const update = (id: number, p: Partial<Turn>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const submit = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    const id = Date.now();
    const history = turns.filter((t) => t.status === "pronto").slice(-3).map((t) => ({ q: t.q, sql: t.sql || null, answer: t.answer || "" }));
    setTurns((ts) => [...ts, { id, q, status: "pensando" }]);
    setText("");
    const plan = await ask({ stage: "sql", question: q, schema: schemaText(), today: K.S.today, latest_month: K.closedMonth(), history });
    if (!plan.ok) { update(id, { status: "erro", error: plan.why }); return; }
    if (!plan.sql) { update(id, { status: "pronto", sql: null, answer: plan.text || "não sei responder isso com os dados do ofin." }); return; }
    update(id, { status: "rodando", why: plan.text, sql: plan.sql });
    let result: QueryResult;
    try { result = await query(plan.sql); } catch (e) { update(id, { status: "erro", error: "a consulta falhou: " + (e instanceof Error ? e.message : String(e)) }); return; }
    update(id, { status: "resumindo", result });
    const fin = await ask({ stage: "answer", question: q, sql: plan.sql, rows: sample(result) });
    update(id, fin.ok ? { status: "pronto", answer: fin.text } : { status: "pronto", answer: "", error: "não consegui escrever a resposta: " + fin.why });
  };

  return (
    <div className="ask">
      <div className="ask-thread">
        {!turns.length ? (
          <div className="ask-empty stack">
            <h2>Pergunte em português</h2>
            <p className="muted">O Claude do seu desktop lê só a pergunta e a descrição das tabelas, escreve uma consulta SQL, e o ofin roda a consulta aqui no navegador sobre os seus lançamentos. Ele não tem acesso a nada além do que você vê na resposta.</p>
            <div className="ask-sugs">{suggestions().map((s) => <button key={s} type="button" className="mv-chip is-sm" onClick={() => submit(s)}>{s}</button>)}</div>
          </div>
        ) : turns.map((t) => (
          <article key={t.id} className="turn enter">
            <div className="turn-q">{t.q}</div>
            <div className="turn-a stack">
              {t.status === "pensando" ? <div className="dim small ask-wait">o Claude está escrevendo a consulta…</div> : null}
              {t.status === "rodando" ? <div className="dim small ask-wait">rodando a consulta…</div> : null}
              {t.status === "resumindo" ? <div className="dim small ask-wait">escrevendo a resposta…</div> : null}
              {t.answer ? <p className="turn-answer">{masked(t.answer)}</p> : null}
              {t.error ? <div className="notice is-err"><span className="mv-dot is-down" /><span>{t.error}</span></div> : null}
              {t.result ? <ResultView r={t.result} initialLimit={12} /> : null}
              {t.sql ? <details className="turn-sql"><summary>{t.why || "a consulta"}</summary><pre className="num">{t.sql}</pre></details> : null}
              {t.result && t.result.rows.length === 1 && t.result.columns.length <= 4 ? <div className="dim xs">{t.result.columns.map((c, i) => c + ": " + fmtCell(c, t.result!.rows[0][i])).join(" · ")}</div> : null}
            </div>
          </article>
        ))}
        <div ref={end} />
      </div>
      <form className="ask-bar" onSubmit={(e) => { e.preventDefault(); void submit(text); }}>
        <textarea className="mv-input ask-input" rows={1} placeholder="ex.: quanto gastei com uber em 2025?" aria-label="sua pergunta" maxLength={1000} value={text} disabled={busy}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(text); } }} />
        <button type="submit" className="mv-btn is-primary" disabled={busy || !text.trim()} aria-label="perguntar"><Icon name="send" /></button>
        {turns.length ? <button type="button" className="mv-btn is-ghost" disabled={busy} onClick={() => setTurns([])}>limpar</button> : null}
      </form>
    </div>
  );
}

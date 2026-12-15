import { useEffect, useState } from "react";
import { K, showToast, useKernel } from "../store.ts";
import { SCHEMA, query } from "./db.ts";
import type { QueryResult } from "./db.ts";
import { SqlEditor } from "./Editor.tsx";
import { ResultView } from "./Result.tsx";
import "./sql.css";

const EXAMPLES: [string, string][] = [
  ["sobrou por mês", "SELECT mes, entrou, gastou, sobrou, taxa_poupanca\nFROM meses\nWHERE fechado = 1\nORDER BY mes DESC\nLIMIT 24"],
  ["gastos por grupo, 12 meses completos", "SELECT grupo_nome, ROUND(SUM(valor), 2) AS total\nFROM gastos\nWHERE mes IN (SELECT mes FROM meses WHERE completo = 1 ORDER BY mes DESC LIMIT 12)\nGROUP BY grupo_nome\nORDER BY total DESC"],
  ["delivery por mês", "SELECT mes_gasto AS mes, ROUND(SUM(gasto), 2) AS gasto\nFROM lancamentos\nWHERE categoria LIKE 'delivery%' OR descricao LIKE '%ifood%'\nGROUP BY mes_gasto\nORDER BY mes_gasto"],
  ["maiores gastos do último ano com extrato", "SELECT data, descricao, grupo_nome, gasto\nFROM lancamentos\nWHERE gasto > 0 AND substr(data, 1, 4) = (SELECT substr(MAX(mes), 1, 4) FROM meses WHERE fechado = 1)\nORDER BY gasto DESC\nLIMIT 30"],
  ["salário por ano", "SELECT substr(mes, 1, 4) AS ano, ROUND(SUM(salario), 2) AS salario, ROUND(SUM(entrou), 2) AS entrou\nFROM meses\nGROUP BY ano\nORDER BY ano"],
];

interface Saved { name: string; sql: string }
const loadSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem("ofin:sql:saved") || "[]"); } catch { return []; } };
const storeSaved = (s: Saved[]) => { try { localStorage.setItem("ofin:sql:saved", JSON.stringify(s)); } catch { /* private mode */ } };

export default function Notebook() {
  useKernel();
  const [text, setText] = useState(() => localStorage.getItem("ofin:sql:draft") || EXAMPLES[0][1]);
  const [res, setRes] = useState<QueryResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(loadSaved);
  const [name, setName] = useState("");
  const run = async () => {
    setBusy(true); setErr(null);
    try { setRes(await query(text)); } catch (e) { setRes(null); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  useEffect(() => { void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (v: string) => { setText(v); try { localStorage.setItem("ofin:sql:draft", v); } catch { /* private mode */ } };
  return (
    <div className="sqlnb">
      <div className="sqlnb-main stack">
        <SqlEditor value={text} onChange={edit} onRun={run} />
        <div className="row">
          <button type="button" className="mv-btn is-sm is-primary" disabled={busy} onClick={run}>{busy ? "rodando…" : "rodar (ctrl+enter)"}</button>
          <input className="mv-input is-sm sqlnb-name" placeholder="nome pra salvar" aria-label="nome da consulta" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="mv-btn is-sm" onClick={() => { if (!name) { showToast("dê um nome pra consulta", "warn"); return; } const next = saved.filter((s) => s.name !== name).concat({ name, sql: text }); setSaved(next); storeSaved(next); showToast("consulta salva neste navegador"); }}>salvar</button>
          <span className="grow" />
          <span className="dim xs">só leitura · os dados estão neste navegador, já classificados como nas Perguntas</span>
        </div>
        {err ? <div className="notice is-err"><span className="mv-dot is-down" /><span className="num">{err}</span></div> : null}
        {res ? <ResultView r={res} /> : null}
      </div>
      <aside className="sqlnb-side stack">
        <section className="stack">
          <h3 className="eyebrow">exemplos</h3>
          {EXAMPLES.map(([l, q]) => <button key={l} type="button" className="sqlnb-ex" onClick={() => edit(q)}>{l}</button>)}
        </section>
        {saved.length ? (
          <section className="stack">
            <h3 className="eyebrow">salvas</h3>
            {saved.map((s) => <div key={s.name} className="row"><button type="button" className="sqlnb-ex grow" onClick={() => edit(s.sql)}>{s.name}</button><button type="button" className="mv-btn is-sm is-ghost" aria-label={"apagar " + s.name} onClick={() => { const next = saved.filter((x) => x.name !== s.name); setSaved(next); storeSaved(next); }}>×</button></div>)}
          </section>
        ) : null}
        <section className="stack">
          <h3 className="eyebrow">tabelas</h3>
          {SCHEMA.map((t) => (
            <details key={t.name} className="sqlnb-t">
              <summary><code>{t.name}</code> <span className="dim xs">{t.note}</span></summary>
              <ul>{t.columns.map((c) => <li key={c.name}><code>{c.name}</code> <span className="dim">{c.type.toLowerCase()}</span>{c.note ? <div className="dim xs">{c.note}</div> : null}</li>)}</ul>
            </details>
          ))}
          <p className="dim xs">{K.pl(K.TX.length, "lançamento")} · {K.pl(K.months().length, "mês", "meses")}</p>
        </section>
      </aside>
    </div>
  );
}

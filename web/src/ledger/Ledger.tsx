import { useEffect, useMemo, useState } from "react";
import { K, showToast, useKernel } from "../store.ts";
import { PRESETS } from "../kernel/kernel.ts";
import type { Filter } from "../kernel/types.ts";
import { setParam, useRoute } from "../router.ts";
import { Icon } from "../shell/icons.tsx";
import { TxTable, newTableState } from "../ui/TxTable.tsx";
import type { TableState } from "../ui/TxTable.tsx";
import { MonthPivot } from "../questions/parts.tsx";
import { anchorMonth, presetLabel } from "../questions/go.ts";
import { openTx } from "./drawerStore.ts";
import "./ledger.css";

const FLOW_CHIPS: [string, string][] = [["gasto", "gastos"], ["salario", "salário"], ["renda_outra", "outras entradas"], ["rendimento", "rendimento"], ["cripto", "cripto"], ["corretora", "corretora"], ["conta_sua_saida", "pra sua outra conta"], ["conta_sua_entrada", "da sua outra conta"], ["voltou", "voltou dos investimentos"], ["emprestou", "emprestou"], ["devolveram", "te devolveram"], ["fatura_paga", "fatura paga"]];
const ACC_CHIPS: [string, string][] = [["conta", "conta corrente"], ["cartao", "cartão"], ["vale", "vale-refeição"]];

function fromUrl(q: URLSearchParams): Filter {
  const raw = q.get("f");
  if (raw) { try { return JSON.parse(raw); } catch { /* fall through */ } }
  const F: Filter = { preset: q.get("q") || q.get("dark") || q.get("rule") ? "tudo" : "mes" };
  if (F.preset === "mes") Object.assign(F, K.presetRange("mes", anchorMonth()));
  if (q.get("q")) F.q = q.get("q") as string;
  if (q.get("dark")) F.dark = true;
  if (q.get("rule")) F.rule = +(q.get("rule") as string);
  return F;
}

function loadViews(): { name: string; F: string }[] { try { return JSON.parse(localStorage.getItem("ofin-deck:views") || "[]"); } catch { return []; } }
function saveViews(v: { name: string; F: string }[]) { try { localStorage.setItem("ofin-deck:views", JSON.stringify(v)); } catch { /* private mode */ } }

export default function Ledger() {
  useKernel();
  const route = useRoute();
  const F = useMemo(() => fromUrl(route.q), [route.q]);
  const setF = (next: Filter) => setParam("f", JSON.stringify(next));
  const patch = (p: Partial<Filter>) => setF({ ...F, ...p });
  const [qText, setQText] = useState(F.q || "");
  useEffect(() => setQText(F.q || ""), [F.q]);
  useEffect(() => { const t = setTimeout(() => { if ((qText || "") !== (F.q || "")) patch({ q: qText || undefined }); }, 220); return () => clearTimeout(t); }, [qText]); // eslint-disable-line react-hooks/exhaustive-deps

  const [st, setSt] = useState<TableState>(() => newTableState(F.sort || "data"));
  const [cur, setCur] = useState(0);
  const [csv, setCsv] = useState(false);
  const [openFilters, setOpenFilters] = useState(false);
  const [views, setViews] = useState(loadViews);
  const [viewName, setViewName] = useState("");
  const txs = useMemo(() => K.sortTx(K.filter(K.TX, F), st.sort, st.dir), [F, st.sort, st.dir, K.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const per = 50;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && el.closest && el.closest("input,textarea,select,.drawer.is-open")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const move = (i: number) => { const n = Math.max(0, Math.min(txs.length - 1, i)); setCur(n); setSt((s) => ({ ...s, page: Math.floor(n / per) })); };
      if (e.key === "j") move(cur + 1);
      else if (e.key === "k") move(cur - 1);
      else if (e.key === "c" && txs[cur]) openTx(txs[cur].id);
      else if (e.key === "x" && txs[cur]) { const sel = new Set(st.sel); if (sel.has(txs[cur].id)) sel.delete(txs[cur].id); else sel.add(txs[cur].id); setSt({ ...st, sel }); }
      else if (e.key === "e") setCsv((v) => !v);
      else if (e.key === "/") { const i = document.getElementById("ledger-q"); if (i) i.focus(); }
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  useEffect(() => { const r = document.querySelector(".txt-table tr.is-cursor"); if (r) r.scrollIntoView({ block: "nearest" }); }, [cur]);

  const nF = (["q", "acc", "megas", "cats", "flows", "dark", "src"] as const).filter((k) => (Array.isArray(F[k]) ? (F[k] as unknown[]).length : F[k])).length + (F.rule != null ? 1 : 0) + (F.internal ? 1 : 0) + (F.sweep ? 1 : 0) + (F.comp ? 1 : 0);
  // Periods count back from the month on screen; "tudo" runs to the newest transaction.
  const anchor = F.to && K.closedMonths().includes(F.to.slice(0, 7)) ? F.to.slice(0, 7) : anchorMonth();
  const setPreset = (k: string) => { const r = K.presetRange(k, anchor); setF({ ...F, preset: k, ...(k !== "custom" ? { from: r.from, to: r.to } : {}) }); };
  const toggleIn = (key: "acc" | "flows", v: string) => { const a = [...(F[key] || [])]; const i = a.indexOf(v); if (i < 0) a.push(v); else a.splice(i, 1); patch({ [key]: a }); };
  const label = F.preset && F.preset !== "custom" ? K.presetRange(F.preset, F.preset === "tudo" ? K.latestMonth() : anchor).label : (F.from ? K.dLabel(F.from) : "início") + " → " + (F.to ? K.dLabel(F.to) : "hoje");
  const csvText = csv ? K.csv(txs) : "";
  const pivotMonths = K.months().filter((m) => (!F.from || K.monthEnd(m) >= F.from) && (!F.to || m + "-01" <= F.to)).slice(-12);

  return (
    <div className="ledger">
      <div className="ledger-top">
        <div className="ledger-search">
          <Icon name="search" />
          <input id="ledger-q" className="mv-input" type="search" placeholder="buscar descrição ou categoria… (/)" aria-label="buscar" value={qText} onChange={(e) => setQText(e.target.value)} />
        </div>
        <div className="mv-chips" role="group" aria-label="período">
          {PRESETS.map((p) => <button key={p.k} type="button" className="mv-chip is-sm" aria-pressed={F.preset === p.k} onClick={() => setPreset(p.k)}>{presetLabel(p, anchor)}</button>)}
        </div>
        {F.preset === "custom" ? <span className="row"><input className="mv-input is-sm" type="date" aria-label="de" value={F.from || ""} onChange={(e) => patch({ from: e.target.value })} />→<input className="mv-input is-sm" type="date" aria-label="até" value={F.to || ""} onChange={(e) => patch({ to: e.target.value })} /></span> : null}
        <button type="button" className={"mv-btn is-sm" + (openFilters ? " is-primary" : "")} aria-expanded={openFilters} onClick={() => setOpenFilters((v) => !v)}>filtros{nF ? " (" + nF + ")" : ""}</button>
      </div>
      {openFilters ? (
        <div className="ledger-filters enter">
          <div className="fgroup"><span className="mv-label">conta</span><div className="mv-chips">{ACC_CHIPS.map(([v, l]) => <button key={v} type="button" className="mv-chip is-sm" aria-pressed={(F.acc || []).includes(v)} onClick={() => toggleIn("acc", v)}>{l}</button>)}</div></div>
          <div className="fgroup"><span className="mv-label">fluxo</span><div className="mv-chips is-wrap">{FLOW_CHIPS.map(([v, l]) => <button key={v} type="button" className="mv-chip is-sm" aria-pressed={(F.flows || []).includes(v)} onClick={() => toggleIn("flows", v)}>{l}</button>)}</div></div>
          <div className="fgroup"><span className="mv-label">grupo</span>
            <select className="mv-input is-sm" aria-label="grupo" value={(F.megas || [])[0] || ""} onChange={(e) => patch({ megas: e.target.value ? [e.target.value] : [] })}>
              <option value="">todos</option>{[...new Set(K.TX.map((t) => t.m))].sort().map((m) => <option key={m} value={m}>{K.megaLabel(m)}</option>)}
            </select></div>
          <label className="check"><input type="checkbox" checked={!!F.internal} onChange={(e) => patch({ internal: e.target.checked })} /> mostrar transferências entre suas contas e pagamentos de fatura</label>
          <label className="check"><input type="checkbox" checked={!!F.sweep} onChange={(e) => patch({ sweep: e.target.checked })} /> mostrar o vai-e-vem automático do CDB</label>
          <label className="check"><input type="checkbox" checked={!!F.dark} onChange={(e) => patch({ dark: e.target.checked })} /> só os sem categoria</label>
          <div className="fgroup"><span className="mv-label">visões salvas</span>
            <div className="row">
              <select className="mv-input is-sm" aria-label="visões salvas" value="" onChange={(e) => { const v = views.find((x) => x.name === e.target.value); if (v) setF(JSON.parse(v.F)); }}>
                <option value="">abrir… ({views.length})</option>{views.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </select>
              <input className="mv-input is-sm" placeholder="nome da visão" aria-label="nome da visão" value={viewName} onChange={(e) => setViewName(e.target.value)} />
              <button type="button" className="mv-btn is-sm" onClick={() => { if (!viewName) { showToast("dê um nome pra visão", "warn"); return; } const next = views.filter((x) => x.name !== viewName).concat({ name: viewName, F: JSON.stringify(F) }); setViews(next); saveViews(next); showToast("visão “" + viewName + "” salva neste navegador"); }}>salvar visão</button>
              {views.length ? <button type="button" className="mv-btn is-sm is-ghost" onClick={() => { const v = views[views.length - 1]; const next = views.slice(0, -1); setViews(next); saveViews(next); showToast("apagada: " + v.name); }}>apagar a última</button> : null}
              <button type="button" className="mv-btn is-sm is-ghost" onClick={() => { setQText(""); setF({ preset: "mes", ...K.presetRange("mes", K.closedMonth()) }); }}>limpar filtros</button>
            </div></div>
        </div>
      ) : null}

      <details className="ledger-pivot">
        <summary>tabela por grupo e mês (cartão pela data da compra)</summary>
        <MonthPivot months={pivotMonths} onCell={(m, mega) => setF({ ...F, preset: "custom", from: m + "-01", to: K.monthEnd(m), megas: [mega], comp: true })} />
      </details>

      <div className="row ledger-head">
        <b>{K.pl(txs.length, "lançamento")}</b>
        <span className="dim small">{label}{K.latestDate() ? " · último dado: " + K.dLabel(K.latestDate()) : ""}</span>
        {F.dark ? <span className="mv-pill is-warn">só os sem categoria</span> : null}
        {F.comp ? <span className="mv-pill">pela data da compra</span> : null}
        {F.rule != null ? <span className="mv-pill">regra #{F.rule}</span> : null}
        <span className="grow" />
        <span className="dim xs ledger-keys">j/k anda · c categoriza · x marca · e CSV</span>
        <button type="button" className="mv-btn is-sm" onClick={() => setCsv((v) => !v)}>{csv ? "fechar CSV" : "CSV"}</button>
      </div>
      {csv ? (
        <div className="csvbox">
          <div className="row"><b>{K.pl(txs.length, "linha")}, exatamente o que está na lista</b>
            <button type="button" className="mv-btn is-sm is-primary" onClick={() => { const url = URL.createObjectURL(new Blob(["﻿" + csvText], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = "ofin-" + K.S.today + ".csv"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }}><Icon name="dl" size={14} /> baixar .csv</button>
            <button type="button" className="mv-btn is-sm" onClick={() => { navigator.clipboard.writeText(csvText).then(() => showToast("CSV copiado"), () => showToast("não deu pra copiar", "warn")); }}><Icon name="copy" size={14} /> copiar</button></div>
          <textarea className="mv-input csv" rows={6} readOnly aria-label="CSV" value={csvText.split("\n").slice(0, 40).join("\n") + (txs.length > 39 ? "\n…" : "")} />
        </div>
      ) : null}
      <TxTable txs={txs} pageSize={per} select state={st} onState={setSt} cursor={cur} />
    </div>
  );
}

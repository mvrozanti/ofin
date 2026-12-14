import { useEffect, useId, useMemo, useState } from "react";
import { K, showToast, useKernel } from "../store.ts";
import { DARK, suggestPattern, txSign } from "../kernel/kernel.ts";
import type { AccType, Tx } from "../kernel/types.ts";
import { navigate } from "../router.ts";
import { Icon } from "../shell/icons.tsx";
import { Money } from "../ui/TxTable.tsx";
import { PT_TYPE, conflictText, countsAs, megaOptions, ruleText, shown } from "../ui/tx.ts";
import { openTx, useOpenTx } from "./drawerStore.ts";
import "./drawer.css";

export function Drawer() {
  const id = useOpenTx();
  const k = useKernel();
  const t = id ? k.TX.find((x) => x.id === id) || null : null;
  useEffect(() => {
    if (!id) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") openTx(null); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [id]);
  return (
    <div className={"drawer" + (t ? " is-open" : "")} onMouseDown={(e) => { if (e.target === e.currentTarget) openTx(null); }}>
      {t ? <DrawerPanel key={t.id + ":" + k.version} t={t} /> : null}
    </div>
  );
}

function DrawerPanel({ t }: { t: Tx }) {
  const dl = useId();
  const rule = t.rule != null ? K.S.rules.find((r) => r.id === t.rule) : null;
  const ov = K.S.overrides.get(t.id);
  const cat0 = K.catName(t.c);
  const [f, setF] = useState({
    mode: "once" as "once" | "rule", mega: t.m || "outros", category: cat0, internal: t.m === "internal", pattern_type: "contains", pattern: suggestPattern(t.ds),
    priority: 50, note: K.S.notes.get(t.id) || "", account_type: t.at as AccType | "", sign: txSign(t.at, t.a) as string,
  });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const catId = () => K.catFromLabel(f.category, t.c);
  const preview = useMemo(() => f.mode === "rule" ? K.previewRule({ pattern: f.pattern, pattern_type: f.pattern_type, account_type: (f.account_type || null) as AccType | null, sign: f.sign || null, priority: f.priority, mega: f.internal ? "internal" : f.mega, category: K.catFromLabel(f.category, t.c), is_internal: f.internal }) : null, [f, t.c]);
  const cats = useMemo(() => [...new Set(K.TX.filter((x) => x.m === f.mega).map((x) => K.catName(x.c)).filter(Boolean))].sort(), [f.mega]);
  const opts = megaOptions();
  if (f.mega && !opts.includes(f.mega)) opts.unshift(f.mega);
  const where = (m: string, c: string) => K.megaLabel(m) + (K.catName(c) && K.catLabel(m, c) !== K.megaLabel(m) ? " / " + K.catLabel(m, c) : "");
  const doc = t.doc != null && K.DOCS[t.doc] ? K.DOCS[t.doc] : null;
  const fx = K.fxText(t.fx, true);
  const lock = K.S.lock;

  const run = async (p: Promise<{ ok: boolean; why?: string; [k: string]: any }>, ok: (r: any) => string) => {
    setBusy(true);
    const r = await p;
    setBusy(false);
    if (!r.ok) { showToast(r.why || "erro", "err"); return; }
    openTx(null);
    showToast(ok(r));
  };
  const save = () => {
    if (!f.internal && (!f.mega || f.mega === "internal")) { showToast("escolha um grupo pra esse lançamento", "warn"); return; }
    const category = catId();
    if (f.mode === "rule" && !category) { showToast("escreva a categoria da regra", "warn"); return; }
    const body = { mode: f.mode, mega: f.internal ? "internal" : f.mega, category: category || null, is_internal: f.internal, note: f.note || null, pattern_type: f.pattern_type, pattern: f.pattern, priority: f.priority, account_type: f.account_type || null, sign: f.sign || null };
    void run(K.categorize([t.id], body), (r) => f.mode === "rule" ? "regra #" + r.rule_id + " criada · " + K.pl(r.changed || 0, "lançamento mudou", "lançamentos mudaram") : "salvo");
  };

  return (
    <aside className="drawer-panel enter" role="dialog" aria-label="lançamento">
      <header className="drawer-h">
        <div className="grow">
          <div className="eyebrow">{t.at === "BANK" ? "conta corrente" : t.at === "BENEFIT" ? "vale-refeição (Swile)" : "cartão"} · {K.dLabel(t.d)}</div>
          <h2 className="drawer-title">{t.ds}</h2>
        </div>
        <button type="button" className="mv-btn is-icon is-ghost" aria-label="fechar" onClick={() => openTx(null)}><Icon name="x" /></button>
      </header>
      <div className="drawer-b">
        <div className="drawer-amount"><Money v={shown(t)} /></div>
        <dl className="kv">
          {fx ? <><dt>câmbio</dt><dd className="num">{fx}</dd></> : null}
          {doc ? <><dt>veio de</dt><dd><button type="button" className="linkbtn" onClick={() => { openTx(null); navigate("/dados/documentos/" + encodeURIComponent(doc.id)); }}>{doc.fn}</button></dd></> : null}
          <dt>conta como</dt>
          <dd className="row">
            <span>{countsAs(t)}</span>
            {t.flowP === "salario_conta_sua" ? <button type="button" className="mv-btn is-sm is-ghost" disabled={lock || busy} onClick={() => run(K.categorize([t.id], { mode: "once", mega: "internal", category: "transferencia_propria", is_internal: true }), () => "não conta mais como salário")}>não era salário</button> : null}
          </dd>
        </dl>

        <section className="drawer-sec">
          <h3>por que está nesta categoria</h3>
          {ov ? (
            <div className="row"><span className="mv-pill is-warn">à mão</span><span>{where(t.m, t.c)}</span>
              <button type="button" className="mv-btn is-sm is-ghost" disabled={lock || busy} onClick={() => run(K.categorize([t.id], { mode: "clear" }), () => "voltou pra regra")}>desfazer o manual</button></div>
          ) : rule ? (
            <div className="row"><span>regra #{rule.id}: {ruleText(rule)} → {where(rule.mega, rule.category)}</span>
              <button type="button" className="mv-btn is-sm is-ghost" onClick={() => { openTx(null); navigate("/dados/regras?q=" + encodeURIComponent(rule.pattern)); }}>abrir regra</button></div>
          ) : <div className="dim">sem regra: classificado automaticamente como {where(t.m, t.c)}</div>}
        </section>

        <section className="drawer-sec">
          <h3>pra que foi esse dinheiro</h3>
          <div className="drawer-grid">
            <label className="mv-field"><span className="mv-label">grupo</span>
              <select className="mv-input is-sm" value={f.mega} onChange={(e) => { const was = f.mega; const mega = e.target.value; set({ mega, internal: mega === "internal", category: DARK.includes(was) && f.category === cat0 ? "" : f.category }); }}>
                <option value="" disabled>escolha um grupo…</option>
                {opts.map((m) => <option key={m} value={m}>{K.megaLabel(m)}</option>)}
              </select>
            </label>
            <label className="mv-field"><span className="mv-label">categoria</span>
              <input className="mv-input is-sm" list={dl + "c"} placeholder="ex.: mercado, aluguel, presente…" value={f.category} onChange={(e) => set({ category: e.target.value })} />
              <datalist id={dl + "c"}>{cats.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={f.internal} onChange={(e) => set({ internal: e.target.checked, mega: e.target.checked ? "internal" : f.mega === "internal" ? "" : f.mega })} /> é dinheiro meu entre minhas contas (não é gasto nem renda)</label>
          <div className="row" role="radiogroup" aria-label="aplicar a">
            <label className="check"><input type="radio" name={dl + "mode"} checked={f.mode === "once"} onChange={() => set({ mode: "once" })} /> só esta</label>
            <label className="check"><input type="radio" name={dl + "mode"} checked={f.mode === "rule"} onChange={() => set({ mode: "rule" })} /> esta e todas parecidas (regra)</label>
          </div>
          {f.mode === "rule" ? (
            <div className="drawer-rule">
              <div className="drawer-grid">
                <label className="mv-field"><span className="mv-label">tipo</span>
                  <select className="mv-input is-sm" value={f.pattern_type} onChange={(e) => set({ pattern_type: e.target.value })}>{Object.keys(PT_TYPE).map((x) => <option key={x} value={x}>{PT_TYPE[x]}</option>)}</select></label>
                <label className="mv-field"><span className="mv-label">texto</span><input className="mv-input is-sm" value={f.pattern} onChange={(e) => set({ pattern: e.target.value })} /></label>
                <label className="mv-field"><span className="mv-label">ordem (menor decide primeiro)</span><input className="mv-input is-sm" type="number" min={1} max={999} value={f.priority} onChange={(e) => set({ priority: +e.target.value })} /></label>
                <label className="mv-field"><span className="mv-label">vale pra</span>
                  <select className="mv-input is-sm" value={f.account_type} onChange={(e) => set({ account_type: e.target.value as AccType | "" })}><option value={t.at}>só {t.at === "BANK" ? "conta" : t.at === "CREDIT" ? "cartão" : "vale"}</option><option value="">todas as contas</option></select></label>
                <label className="mv-field"><span className="mv-label">sentido</span>
                  <select className="mv-input is-sm" value={f.sign} onChange={(e) => set({ sign: e.target.value })}><option value={txSign(t.at, t.a)}>{txSign(t.at, t.a) === "debit" ? "só saída" : "só entrada"}</option><option value="">entrada e saída</option></select></label>
              </div>
              {preview ? (
                <div className="drawer-preview">
                  <div><b>{K.pl(preview.n, "lançamento combina", "lançamentos combinam")}</b> · {K.pl(preview.changes, "muda de categoria", "mudam de categoria")}</div>
                  {preview.conflicts.length ? <div className="warn-t">{conflictText(preview.conflicts)}</div> : null}
                  <div className="dim small">{preview.txs.slice(0, 5).map((x) => <div key={x.id}>{K.dShort(x.d)} · {x.ds} · {K.money(x.at === "BANK" ? x.a : -x.a)}</div>)}</div>
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="mv-field"><span className="mv-label">nota</span><textarea className="mv-input" rows={2} placeholder="opcional" value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
          <div className="row drawer-actions">
            {t.at === "BANK" && (t.flow === "gasto" || K.S.loans.has(t.id)) ? (
              <button type="button" className="mv-btn is-sm" disabled={lock || busy} onClick={() => { const was = K.S.loans.has(t.id); void run(K.loanMark(t.id), () => was ? "desmarcado" : "marcado como a receber"); }}>
                {K.S.loans.has(t.id) ? "não é mais a receber" : "marcar como empréstimo (a receber)"}</button>
            ) : null}
            <span className="grow" />
            <button type="button" className="mv-btn is-sm is-ghost" onClick={() => openTx(null)}>cancelar</button>
            <button type="button" className="mv-btn is-sm is-primary" disabled={lock || busy} title={lock ? "somente leitura" : undefined} onClick={save}>{f.mode === "rule" ? "criar regra e aplicar" : "salvar"}</button>
          </div>
          {lock ? <div className="notice is-warn"><span className="mv-dot is-warn" /><span>somente leitura: esta instância não grava nada sem login.</span></div> : null}
        </section>
      </div>
    </aside>
  );
}

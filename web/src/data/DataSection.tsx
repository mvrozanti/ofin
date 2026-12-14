import { useEffect, useMemo, useState } from "react";
import { K, showToast, useKernel } from "../store.ts";
import { navigate, useRoute } from "../router.ts";
import type { AccType, Rule } from "../kernel/types.ts";
import { Icon } from "../shell/icons.tsx";
import { Money } from "../ui/TxTable.tsx";
import { PT_TYPE, conflictText, megaOptions, txLabel } from "../ui/tx.ts";
import { openTx } from "../ledger/drawerStore.ts";
import { CoverageMatrix, PendingBox } from "../questions/parts.tsx";
import { showTx } from "../questions/go.ts";
import "./data.css";

export default function DataSection() {
  useKernel();
  const route = useRoute();
  const tab = route.parts[0] === "regras" ? "regras" : "documentos";
  const docId = route.parts[0] === "documentos" ? route.parts[1] : undefined;
  return (
    <div className="data">
      <nav className="mv-tabs data-tabs" aria-label="dados">
        <a className="mv-tabs__tab" href="/dados" aria-current={tab === "documentos" ? "page" : undefined} onClick={(e) => { e.preventDefault(); navigate("/dados"); }}>documentos</a>
        <a className="mv-tabs__tab" href="/dados/regras" aria-current={tab === "regras" ? "page" : undefined} onClick={(e) => { e.preventDefault(); navigate("/dados/regras"); }}>regras</a>
      </nav>
      {tab === "regras" ? <Rules initialQ={route.q.get("q") || ""} /> : docId ? <DocDetail id={docId} /> : <Docs />}
    </div>
  );
}

function docPeriod(d: ReturnType<typeof K.docStatus>[number]["d"]) {
  return d.t === "extrato" ? K.mLabel(d.y + "-" + String(d.mo).padStart(2, "0")) : d.t === "swile" ? K.dShort(d.s.period_from) + " → " + K.dLabel(d.s.period_to) : "fecha " + K.dLabel(d.s.posting_date || d.y + "-" + String(d.mo).padStart(2, "0") + "-14");
}
const docKind = (t: string, s: Record<string, any>) => (t === "extrato" ? "extrato" : t === "swile" ? "vale-refeição (Swile)" : "fatura " + (s.card_last4 || ""));

function Docs() {
  useKernel();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const all = K.docStatus().slice().reverse();
  const nBad = all.filter((x) => !x.r.ok).length;
  const list = all.filter((x) => (!type || x.d.t === type) && (!status || (status === "bad" ? !x.r.ok : x.r.ok)));
  return (
    <div className="stack data-docs">
      <div className="data-grid">
        <section className="panel"><h3>cobertura: cada mês precisa de 3 PDFs</h3><CoverageMatrix onMonth={(m) => navigate("/perguntas/confiar?m=" + m)} /></section>
        <section className="panel"><h3>o que baixar</h3><PendingBox /></section>
      </div>
      <section className="panel">
        <h3>{nBad ? K.int(nBad) + " de " + K.pl(all.length, "PDF") + (nBad === 1 ? " não confere" : " não conferem") + " com o que o próprio PDF imprime" : all.length === 1 ? "o PDF confere" : "os " + K.pl(all.length, "PDF") + " conferem"}</h3>
        <div className="docwall">{all.slice().reverse().map(({ d, r }) => <button key={d.id} type="button" className={"docwall-d " + (r.ok ? "is-ok" : "is-bad")} title={d.fn + (r.ok ? ": confere" : ": não confere")} onClick={() => navigate("/dados/documentos/" + encodeURIComponent(d.id))}>{d.t === "extrato" ? "E" : d.t === "swile" ? "V" : "F"}</button>)}</div>
      </section>
      <section className="panel stack">
        <div className="row">
          <h3 className="grow">{K.pl(K.DOCS.length, "documento importado", "documentos importados")}</h3>
          <select className="mv-input is-sm" aria-label="tipo" value={type} onChange={(e) => setType(e.target.value)}>{[["", "todos"], ["extrato", "só extratos"], ["fatura", "só faturas"], ["swile", "só vale-refeição"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select className="mv-input is-sm" aria-label="status" value={status} onChange={(e) => setStatus(e.target.value)}>{[["", "todos"], ["bad", "só os que não conferem"], ["ok", "só os que conferem"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        <div className="scrollx">
          <table className="tbl">
            <thead><tr><th>tipo</th><th>período</th><th className="r">totais</th><th>confere?</th><th>arquivo</th></tr></thead>
            <tbody>{list.map(({ d, r }) => (
              <tr key={d.id} className="is-click" tabIndex={0} onClick={() => navigate("/dados/documentos/" + encodeURIComponent(d.id))} onKeyDown={(e) => { if (e.key === "Enter") navigate("/dados/documentos/" + encodeURIComponent(d.id)); }}>
                <td>{docKind(d.t, d.s)}</td>
                <td className="num">{docPeriod(d)}</td>
                <td className="r num">{d.t === "extrato" ? K.moneyK(+d.s.opening_balance) + " → " + K.moneyK(+d.s.closing_balance) : d.t === "swile" ? "saldo " + K.money(+d.s.closing_balance) : K.money(+d.s.total)}</td>
                <td>{r.ok ? <span className="mv-pill is-ok">confere</span> : <span className="mv-pill is-warn">{K.pl(r.bad.length, "soma não bate", "somas não batem")}</span>}</td>
                <td className="dim small">{d.fn}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function DocDetail({ id }: { id: string }) {
  useKernel();
  const d = K.DOCS.find((x) => x.id === id);
  const [raw, setRaw] = useState<string | null>(null);
  if (!d) return <div className="empty-state"><h2>documento não encontrado</h2><button type="button" className="mv-btn is-sm" onClick={() => navigate("/dados")}>voltar</button></div>;
  const r = K.recon(d), s = d.s;
  const kv: [string, string | number][] = d.t === "swile" ? [
    ["período", K.dLabel(s.period_from) + " → " + K.dLabel(s.period_to)], ["extraído em", K.dLabel(s.extracted_on)], ["carteira", (s.wallets || []).join(", ")],
    ["benefício recebido", K.money(+s.deposits_total)], ["créditos (benefício e estornos)", K.money(+s.credits_total)], ["débitos", K.money(+s.debits_total)], ["saldo no fim (soma desde zero)", K.money(+s.closing_balance)], ["movimentos", s.n_movements],
  ] : d.t === "extrato" ? [
    ["período", K.mLong(d.y + "-" + String(d.mo).padStart(2, "0"))], ["saldo inicial (" + K.dLabel(s.opening_date) + ")", K.money(+s.opening_balance)], ["saldo final (" + K.dLabel(s.closing_date) + ")", K.money(+s.closing_balance)],
    ["entradas impressas", K.money(+s.entradas_total)], ["saídas impressas", K.money(+s.saidas_total)], ["foi pro CDB (automático)", K.money(+s.sweep_debit_total)], ["voltou do CDB (automático)", K.money(+s.sweep_credit_total)], ["lançamentos", s.n_transactions],
  ] : [
    ["cartão", (s.card_brand || "") + " " + (s.card_last4 || "")], ["fechamento", K.dLabel(s.posting_date)], ["vencimento", K.dLabel(s.due_date)], ["fatura anterior", K.money(+s.previous_total)], ["pagamento", K.money(+s.payment_amount)],
    ["lançamentos atuais", K.money(+s.current_charges)], ["total desta fatura", K.money(+s.total)], ["IOF", K.money(+s.iof_repasse)], ["limite total / disponível", K.money(+s.limit_total) + " / " + K.money(+s.limit_available)], ["próximo fechamento (estimado)", s.next_close_estimated ? K.dLabel(s.next_close_estimated) : "—"],
  ];
  const title = d.t === "extrato" ? "extrato de " + K.mLong(d.y + "-" + String(d.mo).padStart(2, "0")) : d.t === "swile" ? "vale-refeição Swile, " + K.dLabel(s.period_from) + " → " + K.dLabel(s.period_to) : "fatura que fechou em " + K.dLabel(s.posting_date);
  const loadRaw = () => { if (raw !== null) return; setRaw("carregando…"); fetch("/api/documents/" + encodeURIComponent(d.id) + "/raw", { credentials: "same-origin" }).then((x) => x.json()).then((x) => setRaw(x.raw_text || "(vazio)")).catch(() => setRaw("não consegui carregar o texto")); };
  return (
    <div className="stack">
      <div className="row"><button type="button" className="mv-btn is-sm is-ghost" onClick={() => navigate("/dados")}><Icon name="prev" size={14} /> documentos</button></div>
      <div className="row"><h2 className="data-title">{title}</h2>{r.ok ? <span className="mv-pill is-ok">confere com o PDF</span> : <span className="mv-pill is-warn">não confere</span>}</div>
      <div className="dim small">{d.fn}</div>
      <div className="data-grid">
        <section className="panel"><h3>o que o PDF diz</h3><dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl></section>
        <section className="panel"><h3>soma das linhas × o que o PDF imprime</h3>
          <div className="stack">{r.rows.map((x) => (
            <div key={x.label} className={"recon" + (x.ok === false ? " is-bad" : "")}>
              <span className={"mv-dot " + (x.ok === false ? "is-down" : "is-ok")} />
              <span className="grow">{x.label}{x.hint ? <div className="dim xs">{x.hint}</div> : null}</span>
              <span className="num">{x.unit === "n" ? K.int(x.computed) : K.money(x.computed)}</span>
              {x.ok === false ? <span className="num dim small">PDF {x.unit === "n" ? K.int(x.expected as number) + " · dif. " + K.int(x.diff) : K.money(x.expected) + " · dif. " + K.money(x.diff)}</span> : null}
            </div>))}</div>
        </section>
      </div>
      <section className="panel">
        <h3>{K.pl(r.txs.length, "lançamento")} deste documento</h3>
        <div className="scrollx"><table className="tbl">
          <thead><tr><th>data</th><th>descrição</th><th>categoria</th><th className="r">valor</th><th className="r" title="saldo da conta depois do lançamento. O CDB automático deixa a conta em R$ 1 (R$ 10 até jan/2024) e guarda o resto no CDB">saldo</th><th>tipo</th></tr></thead>
          <tbody>{r.txs.map((t) => (
            <tr key={t.id} className="is-click" onClick={() => openTx(t.id)}>
              <td className="num">{K.dShort(t.d)}</td><td>{t.ds}</td><td className="dim">{txLabel(t).text}</td><td className="r"><Money v={t.a} /></td>
              <td className="r num dim">{t.b != null ? K.money(t.b) : ""}</td>
              <td className="row">{t.sw ? <span className="mv-pill">CDB automático</span> : null}{t.ji ? <span className="mv-pill">juros</span> : null}{t.intl ? <span className="mv-pill">internacional</span> : null}{t.k === "payment" ? <span className="mv-pill is-ok">pagamento</span> : null}{t.k === "iof" ? <span className="mv-pill">IOF</span> : null}{t.k === "refund" ? <span className="mv-pill is-ok">estorno</span> : null}</td>
            </tr>))}</tbody>
        </table></div>
      </section>
      <details className="panel" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) loadRaw(); }}>
        <summary>texto extraído do PDF</summary>
        <pre className="rawtext">{raw}</pre>
      </details>
    </div>
  );
}

const EMPTY_FORM = { pattern_type: "contains", pattern: "", mega: "alimentacao", category: "", account_type: "", sign: "", priority: 100, is_internal: false };

function Rules({ initialQ }: { initialQ: string }) {
  useKernel();
  const [q, setQ] = useState(initialQ);
  const [mega, setMega] = useState("");
  const [show, setShow] = useState<"todas" | "problemas">("todas");
  const [edit, setEdit] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [ef, setEf] = useState<{ pattern: string; priority: number; mega: string; category: string }>({ pattern: "", priority: 0, mega: "", category: "" });
  useEffect(() => setQ(initialQ), [initialQ]);
  const stats = K.ruleStats();
  const dupIds = new Set(stats.dups.flat());
  const megas = [...new Set(K.S.rules.map((r) => r.mega))].sort();
  let list = K.S.rules.slice().sort((a, b) => a.priority - b.priority || a.id - b.id);
  if (mega) list = list.filter((r) => r.mega === mega);
  if (q) list = list.filter((r) => r.pattern.includes(K.norm(q)) || K.norm(K.catLabel(r.mega, r.category)).includes(K.norm(q)));
  if (show === "problemas") list = list.filter((r) => dupIds.has(r.id) || stats.shadowed.has(r.id) || (r.enabled && !stats.matches.get(r.id)));
  const preview = useMemo(() => form.pattern ? K.previewRule({ ...form, category: K.catFromLabel(form.category), is_internal: form.is_internal || form.mega === "internal", account_type: (form.account_type || null) as AccType | null, sign: form.sign || null }) : null, [form]);
  const done = (x: { ok: boolean; why?: string; changed?: number }, ok: string) => { if (x.ok) showToast(ok + " · " + K.pl(x.changed || 0, "lançamento mudou", "lançamentos mudaram")); else showToast(x.why || "erro", "err"); };
  const create = async () => {
    if (!form.pattern) { showToast("escreva o texto que a descrição tem que ter", "warn"); return; }
    if (!form.category) { showToast("escreva a categoria", "warn"); return; }
    const r = await K.categorize([], { ...form, category: K.catFromLabel(form.category), is_internal: form.is_internal || form.mega === "internal", mode: "rule", account_type: form.account_type || null, sign: form.sign || null });
    done(r, "regra #" + r.id + " criada");
    if (r.ok) setForm(EMPTY_FORM);
  };
  const lock = K.S.lock;
  const where = (r: Rule) => K.megaLabel(r.mega) + (K.catName(r.category) && K.catLabel(r.mega, r.category) !== K.megaLabel(r.mega) ? " / " + K.catLabel(r.mega, r.category) : "");
  return (
    <div className="stack">
      <details className="panel">
        <summary>nova regra</summary>
        <div className="rule-form">
          <label className="mv-field"><span className="mv-label">tipo</span><select className="mv-input is-sm" value={form.pattern_type} onChange={(e) => setForm({ ...form, pattern_type: e.target.value })}>{Object.entries(PT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="mv-field span2"><span className="mv-label">texto da descrição</span><input className="mv-input is-sm" placeholder="ex.: padaria" value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} /></label>
          <label className="mv-field"><span className="mv-label">grupo</span><select className="mv-input is-sm" value={form.mega} onChange={(e) => setForm({ ...form, mega: e.target.value })}>{megaOptions().map((m) => <option key={m} value={m}>{K.megaLabel(m)}</option>)}</select></label>
          <label className="mv-field"><span className="mv-label">categoria</span><input className="mv-input is-sm" placeholder="ex.: padaria" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
          <label className="mv-field"><span className="mv-label">vale pra</span><select className="mv-input is-sm" value={form.account_type} onChange={(e) => setForm({ ...form, account_type: e.target.value })}>{[["", "todas as contas"], ["BANK", "só conta"], ["CREDIT", "só cartão"], ["BENEFIT", "só vale"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="mv-field"><span className="mv-label">sentido</span><select className="mv-input is-sm" value={form.sign} onChange={(e) => setForm({ ...form, sign: e.target.value })}>{[["", "entrada e saída"], ["debit", "só saída"], ["credit", "só entrada"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="mv-field"><span className="mv-label">ordem (10 vence 50)</span><input className="mv-input is-sm" type="number" min={0} max={999} value={form.priority} onChange={(e) => setForm({ ...form, priority: +e.target.value })} /></label>
          <label className="check span2"><input type="checkbox" checked={form.is_internal} onChange={(e) => setForm({ ...form, is_internal: e.target.checked })} /> entre suas contas (não é gasto nem renda)</label>
          {preview ? <div className="span2 small"><b>{K.pl(preview.n, "lançamento combina", "lançamentos combinam")}</b> · {K.pl(preview.changes, "muda", "mudam")}{preview.conflicts.length ? <div className="warn-t">{conflictText(preview.conflicts)}</div> : null}</div> : null}
          <div className="span2"><button type="button" className="mv-btn is-sm is-primary" disabled={lock} onClick={create}>criar regra</button></div>
        </div>
      </details>
      <div className="row">
        <input className="mv-input is-sm rule-q" type="search" placeholder="procurar regra…" aria-label="procurar regra" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="mv-input is-sm" aria-label="grupo" value={mega} onChange={(e) => setMega(e.target.value)}><option value="">todos os grupos</option>{megas.map((m) => <option key={m} value={m}>{K.megaLabel(m)} ({K.S.rules.filter((r) => r.mega === m).length})</option>)}</select>
        <select className="mv-input is-sm" aria-label="mostrar" value={show} onChange={(e) => setShow(e.target.value as "todas" | "problemas")}><option value="todas">todas</option><option value="problemas">só as com problema</option></select>
        <span className="grow" />
        <button type="button" className="mv-btn is-sm" disabled={lock} onClick={async () => { const r = await K.recategorizeAll(); if (r.ok) showToast(K.pl(r.changed || 0, "lançamento mudou", "lançamentos mudaram") + " · " + K.pl(r.skipped || 0, "categorizado à mão ficou como estava", "categorizados à mão ficaram como estavam")); else showToast(r.why || "erro", "err"); }}>reaplicar as regras em tudo</button>
      </div>
      <div className="dim small">{K.pl(list.length, "regra")} · {K.pl(stats.dups.length, "duplicada")} · {K.pl(stats.shadowed.size, "nunca decide nada", "nunca decidem nada")} (outra regra decide antes) · ordem: número menor decide primeiro. Reaplicar não mexe no que você categorizou à mão.</div>
      <div className="scrollx">
        <table className="tbl">
          <thead><tr><th className="r">ordem</th><th>quando a descrição…</th><th>vale pra</th><th>vira</th><th className="r">lançamentos</th><th /><th /></tr></thead>
          <tbody>{list.map((r) => {
            const n = stats.matches.get(r.id) || 0;
            const editing = edit === r.id;
            return [
              <tr key={r.id} className={r.enabled ? "" : "is-off"}>
                <td className="r num">{r.priority}</td>
                <td><span className="dim">{PT_TYPE[r.pattern_type] || "contém"} </span><code>{r.pattern}</code></td>
                <td className="dim">{[r.account_type ? (r.account_type === "BANK" ? "conta" : r.account_type === "CREDIT" ? "cartão" : "vale") : "tudo", r.sign === "debit" ? "saída" : r.sign === "credit" ? "entrada" : null].filter(Boolean).join(" · ")}</td>
                <td>{where(r)}</td>
                <td className="r">{n ? <button type="button" className="linkbtn num" onClick={() => showTx({ preset: "tudo", rule: r.id })}>{K.int(n)}</button> : <span className="dim">0</span>}</td>
                <td className="row">
                  {dupIds.has(r.id) ? <span className="mv-pill is-warn">duplicada</span> : null}
                  {stats.shadowed.has(r.id) ? <span className="mv-pill is-warn" title={"combina com " + K.pl(stats.shadowed.get(r.id) as number, "lançamento") + ", mas outra regra com número de ordem menor decide antes"}>nunca decide ({K.int(stats.shadowed.get(r.id) as number)})</span> : null}
                  {!r.enabled ? <span className="mv-pill">desligada</span> : null}
                </td>
                <td className="row rule-acts">
                  <button type="button" className="mv-btn is-sm is-ghost" disabled={lock} onClick={() => { setEdit(editing ? null : r.id); setEf({ pattern: r.pattern, priority: r.priority, mega: r.mega, category: r.category }); }}>editar</button>
                  <button type="button" className="mv-btn is-sm is-ghost" disabled={lock} onClick={async () => done(await K.ruleOp("toggle", r.id), r.enabled ? "desligada" : "ligada")}>{r.enabled ? "desligar" : "ligar"}</button>
                  {confirm === r.id ? <><span className="small">apagar #{r.id}?</span><button type="button" className="mv-btn is-sm is-danger" onClick={async () => { setConfirm(null); done(await K.ruleOp("delete", r.id), "apagada"); }}>sim, apagar</button><button type="button" className="mv-btn is-sm is-ghost" onClick={() => setConfirm(null)}>não</button></>
                    : <button type="button" className="mv-btn is-sm is-ghost" disabled={lock} onClick={() => setConfirm(r.id)}>apagar</button>}
                </td>
              </tr>,
              editing ? (
                <tr key={r.id + "e"} className="rule-edit"><td colSpan={7}>
                  <div className="row">
                    <label className="mv-field grow"><span className="mv-label">texto</span><input className="mv-input is-sm" value={ef.pattern} onChange={(e) => setEf({ ...ef, pattern: e.target.value })} /></label>
                    <label className="mv-field"><span className="mv-label">ordem</span><input className="mv-input is-sm" type="number" value={ef.priority} onChange={(e) => setEf({ ...ef, priority: +e.target.value })} /></label>
                    <label className="mv-field"><span className="mv-label">grupo</span><select className="mv-input is-sm" value={ef.mega} onChange={(e) => setEf({ ...ef, mega: e.target.value })}>{megaOptions().map((m) => <option key={m} value={m}>{K.megaLabel(m)}</option>)}</select></label>
                    <label className="mv-field"><span className="mv-label">categoria</span><input className="mv-input is-sm" value={ef.category} onChange={(e) => setEf({ ...ef, category: e.target.value })} /></label>
                    <button type="button" className="mv-btn is-sm is-primary" onClick={async () => { const x = await K.ruleOp("edit", r.id, ef); if (x.ok) setEdit(null); done(x, "regra #" + r.id + " salva"); }}>salvar regra</button>
                  </div>
                </td></tr>
              ) : null,
            ];
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

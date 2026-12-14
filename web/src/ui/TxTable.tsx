import { useMemo, useState } from "react";
import { K, showToast, useKernel } from "../store.ts";
import { ACC_LABEL } from "../kernel/kernel.ts";
import type { Tx } from "../kernel/types.ts";
import { openTx } from "../ledger/drawerStore.ts";
import { megaOptions, shown, srcInfo, txLabel } from "./tx.ts";
import "./txtable.css";

export function Money({ v, k, sign, tone }: { v: number | null | undefined; k?: boolean; sign?: boolean; tone?: string }) {
  useKernel();
  const cls = tone !== undefined ? tone : v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "";
  return <span className={"num " + cls}>{(k ? K.moneyK : K.money)(v, { sign })}</span>;
}

export function TxLabel({ t }: { t: Tx }) {
  const l = txLabel(t);
  if (l.chip) return <span className="mv-pill is-warn" title={l.title}>{l.text}</span>;
  return <span className={l.tone || undefined} title={l.title}>{l.text}</span>;
}

export interface TableState { page: number; sort: string; dir: "asc" | "desc"; sel: Set<string> }
export const newTableState = (sort = "data"): TableState => ({ page: 0, sort, dir: "desc", sel: new Set() });

export function TxTable({ txs, pageSize = 50, select = false, noSrc = false, empty, state, onState, cursor, sortable = true, initialSort }: {
  txs: Tx[]; pageSize?: number; select?: boolean; noSrc?: boolean; empty?: string; state?: TableState; onState?: (s: TableState) => void; cursor?: number; sortable?: boolean; initialSort?: string;
}) {
  useKernel();
  const [own, setOwn] = useState<TableState>(() => newTableState(initialSort));
  const st = state || own;
  const set = (patch: Partial<TableState>) => { const next = { ...st, ...patch }; if (onState) onState(next); else setOwn(next); };
  const sorted = useMemo(() => (sortable ? K.sortTx(txs, st.sort, st.dir) : txs), [txs, st.sort, st.dir, sortable]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(st.page, pages - 1);
  const rows = sorted.slice(page * pageSize, page * pageSize + pageSize);
  const th = (label: string, key: string | null, cls?: string) => (
    <th className={cls}>{key && sortable ? (
      <button type="button" className={"sortbtn" + (st.sort === key ? " is-on" : "")} onClick={() => set({ sort: key, dir: st.sort === key && st.dir === "desc" ? "asc" : "desc", page: 0 })}>
        {label}{st.sort === key ? (st.dir === "desc" ? " ↓" : " ↑") : ""}
      </button>) : label}</th>
  );
  const toggle = (id: string) => { const sel = new Set(st.sel); if (sel.has(id)) sel.delete(id); else sel.add(id); set({ sel }); };
  const allOn = rows.length > 0 && rows.every((r) => st.sel.has(r.id));
  return (
    <div className="txt">
      <div className="scrollx">
        <table className="tbl txt-table">
          <thead>
            <tr>
              {select ? <th className="txt-cb"><input type="checkbox" aria-label="marcar a página" checked={allOn} onChange={() => { const sel = new Set(st.sel); rows.forEach((r) => (allOn ? sel.delete(r.id) : sel.add(r.id))); set({ sel }); }} /></th> : null}
              {th("data", "data")}{th("conta", null, "txt-acc")}{th("descrição", "desc")}{th("categoria", "cat")}{th("valor", "valor", "r")}{noSrc ? null : th("origem", null, "txt-src")}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((t, i) => {
              const src = srcInfo(t);
              const fx = K.fxText(t.fx);
              return (
                <tr key={t.id} className={"is-click" + (t.dark ? " is-dark" : "") + (st.sel.has(t.id) ? " is-sel" : "") + (cursor === page * pageSize + i ? " is-cursor" : "")} tabIndex={0}
                  onClick={() => openTx(t.id)} onKeyDown={(e) => { if (e.key === "Enter") openTx(t.id); }}>
                  {select ? <td className="txt-cb" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label="selecionar" checked={st.sel.has(t.id)} onChange={() => toggle(t.id)} /></td> : null}
                  <td className="num dim txt-date">{K.dShort(t.d)}<span className="txt-yr">/{t.d.slice(2, 4)}</span></td>
                  <td className="txt-acc dim">{ACC_LABEL[t.at]}</td>
                  <td className="txt-desc"><span>{t.ds}</span>{fx ? <span className="txt-fx dim"> {fx}</span> : null}</td>
                  <td className="txt-cat"><TxLabel t={t} /></td>
                  <td className="r"><Money v={shown(t)} /></td>
                  {noSrc ? null : <td className="txt-src"><span className={"mv-pill " + src.cls} title={src.title}>{src.text}</span></td>}
                </tr>
              );
            }) : <tr><td className="empty" colSpan={7}>{empty || "nada aqui com esses filtros"}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className="txt-pager">
          <span className="dim small">{K.pl(sorted.length, "lançamento")} · página {page + 1} de {pages}</span>
          <button type="button" className="mv-btn is-sm is-ghost" disabled={page === 0} onClick={() => set({ page: page - 1 })}>← anterior</button>
          <button type="button" className="mv-btn is-sm is-ghost" disabled={page >= pages - 1} onClick={() => set({ page: page + 1 })}>próxima →</button>
        </div>
      ) : null}
      {select && st.sel.size ? <BulkBar sel={st.sel} onDone={(sel) => set({ sel })} /> : null}
    </div>
  );
}

export function BulkBar({ sel, onDone }: { sel: Set<string>; onDone: (sel: Set<string>) => void }) {
  const [mega, setMega] = useState("");
  const [cat, setCat] = useState("");
  const [inter, setInter] = useState(false);
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    if (!mega && !cat && !inter) { showToast("escolha um grupo, uma categoria ou marque 'entre suas contas'", "warn"); return; }
    const ids = [...sel];
    setBusy(true);
    const r = await K.categorize(ids, { mode: "once", mega: mega || null, category: cat ? K.catFromLabel(cat) : null, is_internal: inter });
    setBusy(false);
    if (!r.ok) { showToast(r.why || "erro", "err"); return; }
    showToast(K.pl(ids.length, "lançamento categorizado", "lançamentos categorizados"));
    onDone(new Set());
  };
  return (
    <div className="bulk enter" role="region" aria-label="categorizar os selecionados">
      <b>{K.pl(sel.size, "selecionado")}</b>
      <select className="mv-input is-sm" aria-label="grupo" value={mega} onChange={(e) => setMega(e.target.value)}>
        <option value="">grupo…</option>
        {megaOptions().filter((m) => m !== "internal").map((m) => <option key={m} value={m}>{K.megaLabel(m)}</option>)}
      </select>
      <input className="mv-input is-sm" placeholder="categoria" aria-label="categoria" value={cat} onChange={(e) => setCat(e.target.value)} />
      <label className="check"><input type="checkbox" checked={inter} onChange={(e) => setInter(e.target.checked)} /> entre suas contas</label>
      <button type="button" className="mv-btn is-sm is-primary" disabled={busy || K.S.lock} title={K.S.lock ? "somente leitura" : undefined} onClick={apply}>aplicar aos selecionados</button>
      <button type="button" className="mv-btn is-sm is-ghost" onClick={() => onDone(new Set())}>limpar seleção</button>
    </div>
  );
}

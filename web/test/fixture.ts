// A made-up bundle shaped like GET /api/bundle. Every amount and name here is invented; it
// exists to drive every branch of the kernel (salary by PIX, refunds, reversals, card
// payments, loans, the meal card, rent paid early, sweeps, missing PDFs) so the old and new
// kernels can be compared without production data.
import type { Bundle, DocRaw, Fx, Rule, TxRow } from "../src/kernel/types.ts";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const pad = (n: number) => String(n).padStart(2, "0");
const ym = (y: number, m: number) => `${y}-${pad(m)}`;
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
const r2 = (x: number) => Math.round(x * 100) / 100;

export function makeBundle(seed = 7): Bundle {
  const rand = rng(seed);
  const tx: TxRow[] = [];
  const docs: DocRaw[] = [];
  let n = 0;
  const id = () => "t" + String(++n).padStart(5, "0");
  const BANK = 0, CREDIT = 1, BENEFIT = 2;
  type Row = { d: string; at: number; a: number; mega: string | null; cat: string | null; rule: number | null; ds: string; sw?: boolean; ji?: boolean; k?: string | null; intl?: boolean; fx?: Fx | null };
  const rows: Row[] = [];
  const add = (r: Row) => { rows.push(r); return r; };

  const start = { y: 2023, m: 6 }, end = { y: 2026, m: 11 };
  const months: [number, number][] = [];
  for (let y = start.y, m = start.m; y < end.y || (y === end.y && m <= end.m); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);

  const cardFrom = "2023-09";
  for (const [y, m] of months) {
    const M = ym(y, m);
    const L = lastDay(y, m);
    const own = M >= "2024-06" && M <= "2025-03";
    if (!own) add({ d: `${M}-05`, at: BANK, a: 5400 + Math.round(rand() * 300), mega: "renda", cat: "salario", rule: 1, ds: "TED 999.0001 EMPRESA EXEMPLO" });
    else {
      add({ d: `${M}-15`, at: BANK, a: 3100, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO" + pad(15) + "/" + pad(m) });
      add({ d: `${M}-${pad(Math.min(L, 30))}`, at: BANK, a: 3050, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO" + pad(L) + "/" + pad(m) });
    }
    add({ d: `${M}-${pad(L)}`, at: BANK, a: r2(8 + rand() * 9), mega: "renda", cat: "rendimento_cdb", rule: 3, ds: "REND PAGO APLIC AUT MAIS" });
    add({ d: `${M}-06`, at: BANK, a: -3000, mega: "internal", cat: "sweep_aplicacao", rule: null, ds: "APL APLIC AUT MAIS", sw: true });
    add({ d: `${M}-20`, at: BANK, a: 1500, mega: "internal", cat: "sweep_resgate", rule: null, ds: "RES APLIC AUT MAIS", sw: true });
    const rentDay = m % 3 === 0 ? 27 : 5;
    add({ d: `${M}-${pad(rentDay)}`, at: BANK, a: -1890, mega: "moradia", cat: "aluguel", rule: 4, ds: "PAG BOLETO IMOBILIARIA EXEMPLO" });
    add({ d: `${M}-08`, at: BANK, a: -r2(150 + rand() * 120), mega: "utilidades", cat: "luz", rule: 5, ds: "PAG BOLETO ENERGIA" });
    add({ d: `${M}-11`, at: BANK, a: -r2(80 + rand() * 500), mega: "alimentacao", cat: "mercado", rule: 6, ds: "PIX QRS MERCADO BOM" });
    if (m % 2) add({ d: `${M}-13`, at: BANK, a: -r2(40 + rand() * 300), mega: "pix_out", cat: "pix_pessoa", rule: null, ds: "PIX TRANSF CICRANO" + pad(13) + "/" + pad(m) });
    if (m % 4 === 1) add({ d: `${M}-16`, at: BANK, a: -1000, mega: "internal", cat: "gowd", rule: 7, ds: "PIX TRANSF GOWD INST" });
    if (m % 6 === 2) add({ d: `${M}-18`, at: BANK, a: 700, mega: "internal", cat: "gowd", rule: 7, ds: "PIX TRANSF GOWD INST" });
    if (m % 5 === 0) add({ d: `${M}-17`, at: BANK, a: -800, mega: "internal", cat: "investimento", rule: 8, ds: "TED 998.0001 CORRETORA" });
    if (m % 7 === 3) add({ d: `${M}-19`, at: BANK, a: 400, mega: "internal", cat: "resgate_investimento", rule: 8, ds: "TED 998.0001 CORRETORA" });
    if (m % 5 === 2) add({ d: `${M}-21`, at: BANK, a: -600, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO21/" + pad(m) });
    if (m % 4 === 2) add({ d: `${M}-09`, at: BANK, a: 1200, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO09/" + pad(m) });
    if (m === 3) {
      const d1 = add({ d: `${M}-12`, at: BANK, a: -75, mega: "pix_out", cat: "pix_pagamento", rule: null, ds: "PIX TRANSF LOJA X12/03" });
      add({ d: `${M}-13`, at: BANK, a: 75, mega: "internal", cat: "estorno", rule: 9, ds: "EST PIX TRANSF LOJA X" });
      void d1;
      add({ d: `${M}-14`, at: BANK, a: -60, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO14/03" });
      add({ d: `${M}-15`, at: BANK, a: 60, mega: "internal", cat: "estorno", rule: 9, ds: "EST PIX TRANSF FULANO" });
    }
    if (m === 8) {
      add({ d: `${M}-10`, at: BANK, a: 230, mega: "pessoas", cat: "pix_recebido", rule: null, ds: "PIX TRANSF BELTRANO10/08" });
      add({ d: `${M}-12`, at: BANK, a: -230, mega: "renda", cat: "devolucao_pix", rule: 10, ds: "DEV PIX BELTRANO" });
      add({ d: `${M}-22`, at: BANK, a: -120.4, mega: "utilidades", cat: "boleto", rule: null, ds: "PAG BOLETO DIVERSOS" });
      add({ d: `${M}-23`, at: BANK, a: 120.4, mega: "renda", cat: "ressarcimento", rule: 11, ds: "RESSARCIMENTO COMERCIAL" });
    }
    if (M === "2026-06" || M === "2026-07") {
      add({ d: `${M}-10`, at: BANK, a: -4000, mega: "emprestimo", cat: "pessoa_a", rule: 12, ds: "PIX TRANSF PESSOA A10/" + pad(m) });
    }
    if (M === "2026-09") add({ d: `${M}-10`, at: BANK, a: 1500, mega: "emprestimo", cat: "pessoa_a", rule: 12, ds: "PIX TRANSF PESSOA A10/09" });
    if (M === "2025-10") add({ d: `${M}-03`, at: BANK, a: -900, mega: "pix_out", cat: "pix_pessoa", rule: null, ds: "PIX TRANSF AMIGO03/10" });
    if (m === 11) add({ d: `${M}-07`, at: BANK, a: 25, mega: "renda", cat: "credito_cartao", rule: 13, ds: "CREDITO CARTAO" });
    if (m === 2 && y === 2025) add({ d: `${M}-02`, at: BANK, a: 3000, mega: "internal", cat: "transferencia_propria", rule: 2, ds: "PIX TRANSF FULANO02/02" });

    if (M >= cardFrom) {
      for (let i = 0; i < 6; i++) add({ d: `${M}-${pad(1 + Math.floor(rand() * 27))}`, at: CREDIT, a: r2(20 + rand() * 180), mega: i % 2 ? "alimentacao" : "transporte", cat: i % 2 ? "restaurante" : "uber", rule: i % 2 ? 14 : 15, ds: i % 2 ? "RESTAURANTE SABOR" : "UBER *TRIP" });
      if (m % 3 === 1) {
        add({ d: `${M}-04`, at: CREDIT, a: 349.9, mega: "compra_online", cat: "amazon", rule: 16, ds: "AMAZON MARKETPLACE" });
        add({ d: `${M}-20`, at: CREDIT, a: -349.9, mega: "compra_online", cat: "amazon", rule: 16, ds: "ESTORNO AMAZON MARKETPLACE" });
      }
      if (m % 4 === 0) {
        const usd = r2(10 + rand() * 40), rate = r2(5 + rand());
        add({ d: `${M}-09`, at: CREDIT, a: r2(usd * rate), mega: "assinatura", cat: "ia", rule: 17, ds: "AI SERVICE SUBSCR", intl: true, fx: [usd, "USD", rate] });
        add({ d: `${M}-12`, at: CREDIT, a: r2(usd * rate * 0.035), mega: "taxas", cat: "iof", rule: null, ds: "REPASSE DE IOF", k: "iof" });
      }
      if (m === 6) add({ d: `${M}-15`, at: CREDIT, a: -3.2, mega: "taxas", cat: "iof", rule: null, ds: "ESTORNO IOF COMPRA" });
      if (m === 10) add({ d: `${M}-15`, at: CREDIT, a: -40, mega: "alimentacao", cat: "restaurante", rule: 14, ds: "CREDITO PARCIAL RESTAURANTE" });
    }
    if (M >= "2026-03") {
      add({ d: `${M}-11`, at: BENEFIT, a: M === "2026-11" ? 60 : 900, mega: "renda", cat: "vale_refeicao", rule: null, ds: "Benefício Refeição", k: "deposit" });
      for (let i = 0; i < 5; i++) add({ d: `${M}-${pad(12 + i * 3)}`, at: BENEFIT, a: -r2(25 + rand() * 60), mega: "alimentacao", cat: "restaurante", rule: 14, ds: "RESTAURANTE SABOR" });
    }
  }

  // The current month never has an extrato: what exists of it are card purchases up to the last
  // fatura's close and the meal card's statement. This is the shape real data always has.
  for (const day of [2, 5, 8, 10]) add({ d: `2026-12-${pad(day)}`, at: CREDIT, a: r2(30 + rand() * 90), mega: "alimentacao", cat: "restaurante", rule: 14, ds: "RESTAURANTE SABOR" });
  add({ d: "2026-12-09", at: CREDIT, a: 64.9, mega: "pix_out", cat: "outros", rule: null, ds: "LOJA SEM REGRA" });
  for (const day of [3, 7, 13]) add({ d: `2026-12-${pad(day)}`, at: BENEFIT, a: -r2(20 + rand() * 40), mega: "alimentacao", cat: "restaurante", rule: 14, ds: "RESTAURANTE SABOR" });

  rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));

  // card payments: the fatura closing in month M is paid on day 22 of M from the bank
  const faturaOf = (d: string) => { const day = +d.slice(8); const M = d.slice(0, 7); if (day <= 12) return M; const [y, m] = M.split("-").map(Number); return m === 12 ? ym(y + 1, 1) : ym(y, m + 1); };
  const fat = new Map<string, Row[]>();
  for (const r of rows) if (r.at === CREDIT) { const f = faturaOf(r.d); (fat.get(f) || fat.set(f, []).get(f)!).push(r); }
  const faturaMonths = [...fat.keys()].sort().filter((f) => f <= "2026-12");
  let prevTotal = 0;
  for (const f of faturaMonths) {
    const lines = fat.get(f)!;
    const total = r2(lines.reduce((s, r) => s + r.a, 0));
    if (prevTotal > 0 && f <= "2026-11") {
      const day = `${f}-14`;
      rows.push({ d: day, at: CREDIT, a: -prevTotal, mega: "internal", cat: "pagamento_fatura", rule: null, ds: "PAGAMENTO EFETUADO", k: "payment" });
      rows.push({ d: day, at: BANK, a: -prevTotal, mega: "internal", cat: "pagamento_cartao", rule: 18, ds: "ITAU MC 1234-5678" });
    }
    prevTotal = total;
  }
  rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));

  // documents: one extrato per month (one missing), faturas (one missing), one Swile statement
  const extratoMissing = "2025-05", faturaMissing = "2024-08";
  const docIx = new Map<string, number>();
  let bal = 1000;
  for (const [y, m] of months) {
    const M = ym(y, m);
    const bank = rows.filter((r) => r.at === BANK && r.d.startsWith(M));
    const open = bal;
    let ent = 0, sai = 0, sd = 0, sc = 0;
    for (const r of bank) { if (r.sw) { if (r.a > 0) sc += r.a; else sd -= r.a; } else { if (r.a > 0) ent += r.a; else sai -= r.a; } }
    bal = r2(open + ent - sai);
    if (M === extratoMissing) continue;
    docIx.set("ex:" + M, docs.length);
    docs.push({ id: "doc-ex-" + M, t: "extrato", y, mo: m, fn: `extrato-${M}.pdf`, pv: "extrato_itau_v1", s: {
      opening_balance: String(open), closing_balance: String(bal), opening_date: `${M}-01`, closing_date: `${M}-${pad(lastDay(y, m))}`,
      entradas_total: String(r2(ent + (M === "2024-02" ? 10 : 0))), saidas_total: String(r2(sai)), sweep_debit_total: String(r2(sd)), sweep_credit_total: String(r2(sc)),
      n_transactions: bank.length, cdb_snapshots: [{ date: `${M}-${pad(lastDay(y, m))}`, cdb_balance: String(r2(bal - (M < "2024-02" ? 10 : 1))) }],
    } });
  }
  let prev = 0;
  for (const f of faturaMonths) {
    const lines = rows.filter((r) => r.at === CREDIT && faturaOf(r.d) === f && r.k !== "payment");
    const pays = rows.filter((r) => r.at === CREDIT && r.k === "payment" && r.d === `${f}-14`);
    const dom = r2(lines.filter((r) => !r.intl && r.k !== "iof").reduce((s, r) => s + r.a, 0));
    const intl = r2(lines.filter((r) => r.intl).reduce((s, r) => s + r.a, 0));
    const iof = r2(lines.filter((r) => r.k === "iof").reduce((s, r) => s + r.a, 0));
    const total = r2(dom + intl + iof);
    const [y, m] = f.split("-").map(Number);
    const nm = m === 12 ? ym(y + 1, 1) : ym(y, m + 1);
    if (f !== faturaMissing) {
      docIx.set("fa:" + f, docs.length);
      docs.push({ id: "doc-fa-" + f, t: "fatura", y, mo: m, fn: `fatura-${f}.pdf`, pv: "fatura_itau_v1", s: {
        posting_date: `${f}-12`, due_date: `${f}-20`, previous_total: String(prev), payment_amount: String(r2(pays.reduce((s, r) => s + r.a, 0))),
        domestic_subtotal: String(dom), international_subtotal: String(intl), international_credits: "0", iof_repasse: String(iof),
        current_charges: String(total), total: String(total), card_last4: "1234", card_brand: "MC", next_close_estimated: `${nm}-12`,
        limit_total: "10000", limit_available: "5000",
      } });
    }
    prev = total;
  }
  const swDocIx = docs.length;
  const ben = rows.filter((r) => r.at === BENEFIT);
  docs.push({ id: "doc-swile", t: "swile", y: null, mo: null, fn: "swile.pdf", pv: "swile_v1", s: {
    period_from: "2026-01-01", period_to: "2026-12-13", extracted_on: "2026-12-13", wallets: ["Refeição"],
    n_movements: ben.length, n_descriptions: ben.length, credits_total: String(r2(ben.filter((r) => r.a > 0).reduce((s, r) => s + r.a, 0))),
    debits_total: String(r2(-ben.filter((r) => r.a < 0).reduce((s, r) => s + r.a, 0))), deposits_total: "0", closing_balance: "0", min_running_balance: "0",
  } });

  let running = 1000;
  for (const r of rows) {
    const docKey = r.at === BANK ? "ex:" + r.d.slice(0, 7) : r.at === CREDIT ? "fa:" + (r.k === "payment" ? r.d.slice(0, 7) : faturaOf(r.d)) : null;
    const di = r.at === BENEFIT ? swDocIx : docKey && docIx.has(docKey) ? (docIx.get(docKey) as number) : null;
    if (r.at === BANK) running = r2(running + r.a);
    tx.push([id(), r.d, r.at, r.a, r.mega, r.cat, r.rule, r.ds, r.sw ? 1 : 0, r.ji ? 1 : 0, r.k ?? null, r.intl ? 1 : 0, r.fx ?? null, di, r.at === BANK ? running : null]);
  }

  const rules: Rule[] = [
    { id: 1, pattern_type: "contains", pattern: "empresa exemplo", account_type: "BANK", sign: "credit", mega: "renda", category: "salario", is_internal: false, priority: 20, enabled: true },
    { id: 2, pattern_type: "startswith", pattern: "pix transf fulano", account_type: "BANK", sign: null, mega: "internal", category: "transferencia_propria", is_internal: true, priority: 30, enabled: true },
    { id: 3, pattern_type: "contains", pattern: "rend pago aplic", account_type: "BANK", sign: "credit", mega: "renda", category: "rendimento_cdb", is_internal: false, priority: 20, enabled: true },
    { id: 4, pattern_type: "contains", pattern: "imobiliaria", account_type: null, sign: "debit", mega: "moradia", category: "aluguel", is_internal: false, priority: 40, enabled: true },
    { id: 5, pattern_type: "contains", pattern: "energia", account_type: null, sign: null, mega: "utilidades", category: "luz", is_internal: false, priority: 50, enabled: true },
    { id: 6, pattern_type: "contains", pattern: "mercado bom", account_type: null, sign: null, mega: "alimentacao", category: "mercado", is_internal: false, priority: 50, enabled: true },
    { id: 7, pattern_type: "regex", pattern: "gowd|binance", account_type: "BANK", sign: null, mega: "internal", category: "gowd", is_internal: true, priority: 10, enabled: true },
    { id: 8, pattern_type: "contains", pattern: "corretora", account_type: "BANK", sign: null, mega: "internal", category: "investimento", is_internal: true, priority: 10, enabled: true },
    { id: 9, pattern_type: "startswith", pattern: "est pix", account_type: "BANK", sign: "credit", mega: "internal", category: "estorno", is_internal: true, priority: 5, enabled: true },
    { id: 10, pattern_type: "startswith", pattern: "dev pix", account_type: "BANK", sign: "debit", mega: "renda", category: "devolucao_pix", is_internal: false, priority: 5, enabled: true },
    { id: 11, pattern_type: "exact", pattern: "ressarcimento comercial", account_type: "BANK", sign: null, mega: "renda", category: "ressarcimento", is_internal: false, priority: 50, enabled: true },
    { id: 12, pattern_type: "contains", pattern: "pessoa a", account_type: "BANK", sign: null, mega: "emprestimo", category: "pessoa_a", is_internal: false, priority: 30, enabled: true },
    { id: 13, pattern_type: "contains", pattern: "credito cartao", account_type: "BANK", sign: "credit", mega: "renda", category: "credito_cartao", is_internal: false, priority: 50, enabled: true },
    { id: 14, pattern_type: "contains", pattern: "restaurante", account_type: null, sign: null, mega: "alimentacao", category: "restaurante", is_internal: false, priority: 60, enabled: true },
    { id: 15, pattern_type: "contains", pattern: "uber", account_type: "CREDIT", sign: null, mega: "transporte", category: "uber", is_internal: false, priority: 60, enabled: true },
    { id: 16, pattern_type: "contains", pattern: "amazon", account_type: null, sign: null, mega: "compra_online", category: "amazon", is_internal: false, priority: 60, enabled: true },
    { id: 17, pattern_type: "contains", pattern: "ai service", account_type: "CREDIT", sign: null, mega: "assinatura", category: "ia", is_internal: false, priority: 60, enabled: true },
    { id: 18, pattern_type: "startswith", pattern: "itau mc", account_type: "BANK", sign: "debit", mega: "internal", category: "pagamento_cartao", is_internal: true, priority: 10, enabled: true },
    { id: 19, pattern_type: "contains", pattern: "restaurante", account_type: null, sign: null, mega: "alimentacao", category: "restaurante", is_internal: false, priority: 90, enabled: true },
    { id: 20, pattern_type: "contains", pattern: "mercado", account_type: null, sign: null, mega: "alimentacao", category: "mercado", is_internal: false, priority: 99, enabled: false },
    { id: 21, pattern_type: "regex", pattern: "([", account_type: null, sign: null, mega: "outros", category: "outros", is_internal: false, priority: 99, enabled: true },
  ];
  const overrideIds = tx.filter((t) => t[7].startsWith("PIX TRANSF CICRANO")).slice(0, 2).map((t) => t[0]);
  const loanTx = tx.find((t) => t[7] === "PIX TRANSF AMIGO03/10");

  return {
    today: "2026-12-14",
    user: "tester",
    can_write: true,
    tx,
    docs,
    rules,
    overrides: overrideIds.map((x, i) => ({ id: x, mega: "pix_out", category: "pix_pessoa", is_internal: false, note: i ? "nota de teste" : null })),
    loans: loanTx ? [loanTx[0]] : [],
    closed: [{ m: "2026-09", caveat: false }, { m: "2026-10", caveat: true }],
    plan: { cdb: 1500, btc: 1000, rent: 1900, floor: 5000, fireMonthly: 6000 },
    budgets: { alimentacao: 1500, transporte: 400 },
    acc: [{ id: "a1", type: "BANK", sub: null, name: "conta", bal: null }, { id: "a2", type: "CREDIT", sub: null, name: "cartão", bal: null }, { id: "a3", type: "BENEFIT", sub: null, name: "vale", bal: null }],
    snaps: [{ source: "btg", asset: "CDB", value_brl: 4000, taken_at: "2026-12-01", note: null }],
  };
}

// A line-for-line port of the old static/kernel.js. test/golden.test.ts runs both on the
// same bundle and fails on any difference, so change the numbers here only together with
// that test's expectations.
import { CAT_PT, FX_SYM, MEGA_PT, MES, MES_LONGO } from "./labels.ts";
import type {
  AccType, Agg, Balance, Bundle, CompiledRule, Coverage, CovMonth, Doc, Event, Filter, Fx, Issue,
  Override, Pending, Plan, RangeAgg, Recon, ReconRow, Rule, Tx, Waterfall, WriteResult,
} from "./types.ts";

export interface State {
  lock: boolean;
  hide: boolean;
  today: string;
  user: string | null;
  overrides: Map<string, Override>;
  loans: Map<string, boolean>;
  notes: Map<string, string>;
  closed: Set<string>;
  caveat: Set<string>;
  plan: Plan;
  rules: Rule[];
  log: { when?: number; t: string }[];
  snaps: { source: string; asset: string | null; v: number; d: string; note: string | null }[];
}

const AT: AccType[] = ["BANK", "CREDIT", "BENEFIT"];
export const ACC_KEY: Record<AccType, string> = { BANK: "conta", CREDIT: "cartao", BENEFIT: "vale" };
export const ACC_LABEL: Record<string, string> = { BANK: "conta", CREDIT: "cartão", BENEFIT: "vale" };
export const DARK = ["pix_out", "transferencia", "outros"];
export const CRYPTO = ["latam", "aibr", "gowd", "pagali", "bifinity", "novadax"];
const BROKER = ["investimento", "fundo_investimento", "resgate_investimento"];
const CRYPTO_RE = /gowd|novadax|aibr|bifinity|latam|pagali|binance/i;

export const FLOWS: Record<string, { label: string; sign: number; group: string }> = {
  salario: { label: "salário", sign: 1, group: "entrou" },
  renda_outra: { label: "outras entradas", sign: 1, group: "entrou" },
  rendimento: { label: "rendimento do CDB", sign: 1, group: "entrou" },
  salario_conta_sua: { label: "salário (PIX da sua outra conta)", sign: 1, group: "entrou" },
  conta_sua_entrada: { label: "da sua conta em outro banco", sign: 1, group: "voltou" },
  voltou: { label: "voltou dos investimentos", sign: 1, group: "voltou" },
  estorno: { label: "estornos", sign: 1, group: "entrou" },
  gasto: { label: "gastos", sign: -1, group: "saiu" },
  beneficio: { label: "vale-refeição recebido", sign: 1, group: "vale" },
  fatura_paga: { label: "fatura do cartão paga", sign: -1, group: "saiu" },
  cripto: { label: "enviado pra cripto", sign: -1, group: "investido" },
  corretora: { label: "enviado pra corretora", sign: -1, group: "investido" },
  conta_sua_saida: { label: "pra sua conta em outro banco", sign: -1, group: "investido" },
  emprestou: { label: "emprestou", sign: -1, group: "emprestimo" },
  estornado: { label: "estornado", sign: 0, group: "interno" },
  devolveram: { label: "te devolveram (empréstimo)", sign: 1, group: "emprestimo" },
  interno: { label: "outras movimentações entre contas", sign: -1, group: "interno" },
};

export const PRESETS = [
  { k: "mes", label: "mês" }, { k: "3m", label: "3 meses" }, { k: "6m", label: "6 meses" }, { k: "12m", label: "12 meses" },
  { k: "ano", label: "este ano" }, { k: "tudo", label: "tudo" }, { k: "custom", label: "datas…" },
];

const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const strip = (s: string) => (s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "");

export const norm = (s: string) => strip(s).toLowerCase();
export const mLabel = (m: string) => { const [y, mo] = m.split("-"); return MES[+mo - 1] + "/" + y; };
export const mLong = (m: string) => { const [y, mo] = m.split("-"); return MES_LONGO[+mo - 1] + " de " + y; };
export const dLabel = (d: string | null | undefined) => { if (!d) return "—"; const [y, mo, da] = String(d).split("-"); return da + "/" + mo + "/" + y; };
export const dShort = (d: string | null | undefined) => { if (!d) return "—"; const [, mo, da] = String(d).split("-"); return da + "/" + mo; };
export const nextM = (m: string) => { let [y, mo] = m.split("-").map(Number); mo++; if (mo === 13) { mo = 1; y++; } return y + "-" + String(mo).padStart(2, "0"); };
export const prevM = (m: string) => { let [y, mo] = m.split("-").map(Number); mo--; if (mo === 0) { mo = 12; y--; } return y + "-" + String(mo).padStart(2, "0"); };
export const monthEnd = (m: string) => { const [y, mo] = m.split("-").map(Number); return m + "-" + String(new Date(y, mo, 0).getDate()).padStart(2, "0"); };
export const megaLabel = (m: string | null | undefined) => MEGA_PT[m || "outros"] || (m || "outros").replace(/_/g, " ");
export const catLabel = (m: string | null | undefined, c: string | null | undefined) => {
  if (!c || c === "outros" || c === "uncategorized") return megaLabel(m);
  if (/^pessoa_[a-z]{2}$/i.test(c)) return c.replace("_", " ").replace(/ ([a-z]{2})$/i, (_x, y: string) => " " + y.toUpperCase());
  return CAT_PT[c] || c.replace(/_/g, " ");
};
export const catName = (c: string | null | undefined) => (!c || c === "outros" || c === "uncategorized" ? "" : CAT_PT[c] || c.replace(/_/g, " "));
export const catFromLabel = (s: string, prefer?: string | null) => {
  const v = (s || "").trim();
  if (!v) return "";
  const n = v.toLowerCase();
  if (prefer && catName(prefer).toLowerCase() === n) return prefer;
  const hit = Object.keys(CAT_PT).find((k) => CAT_PT[k].toLowerCase() === n);
  return hit || v;
};
export const int = (v: number) => nf0.format(v);
export const pl = (n: number, one: string, many?: string) => int(n) + " " + (n === 1 ? one : many || one + "s");
export const pct = (v: number | null | undefined) => (v === null || v === undefined || !isFinite(v) ? "—" : nf1.format(v * 100) + "%");
export function txSign(at: AccType, a: number) { return at === "CREDIT" ? (a < 0 ? "credit" : "debit") : (a > 0 ? "credit" : "debit"); }

export function compile(r: Rule): CompiledRule {
  const c: CompiledRule = { ...r, pat: r.pattern_type === "regex" ? r.pattern || "" : (r.pattern || "").toLowerCase() };
  if (r.pattern_type === "regex") { try { c.re = new RegExp(c.pat, "i"); } catch { c.re = null; c.bad = true; } }
  return c;
}
function matches(r: CompiledRule, dn: string) {
  if (r.pattern_type === "exact") return dn === r.pat;
  if (r.pattern_type === "startswith") return dn.startsWith(r.pat);
  if (r.pattern_type === "regex") return !!(r.re && r.re.test(dn));
  return r.pat !== "" && dn.indexOf(r.pat) !== -1;
}
export function ruleMatches(r: Rule | CompiledRule, t: Tx) {
  const c = (r as CompiledRule).pat !== undefined ? (r as CompiledRule) : compile(r);
  if (c.account_type && c.account_type !== t.at) return false;
  if (c.sign && c.sign !== txSign(t.at, t.a)) return false;
  return matches(c, t.dn);
}
export function suggestPattern(ds: string) {
  let s = norm(ds).replace(/\d{2}\/\d{2}$/, "").replace(/-\d{2}\/\d{2}$/, "").trim();
  s = s.replace(/\s+\d[\d.\-/#]*$/, "").trim();
  return s.split(" ").slice(0, 4).join(" ");
}

export type Kernel = ReturnType<typeof createKernel>;

export function createKernel() {
  const S: State = {
    lock: false, hide: false, today: new Date().toISOString().slice(0, 10), user: null,
    overrides: new Map(), loans: new Map(), notes: new Map(), closed: new Set(), caveat: new Set(),
    plan: { cdb: null, btc: null, floor: null, rent: null, fireMonthly: null, budgets: {} },
    rules: [], log: [], snaps: [],
  };
  let TX: Tx[] = [];
  let DOCS: Doc[] = [];
  let RAW: Bundle | null = null;
  const cache = new Map<string, unknown>();
  const memo = <T>(key: string, fn: () => T): T => { if (cache.has(key)) return cache.get(key) as T; const v = fn(); cache.set(key, v); return v; };
  const subs = new Set<(why: string) => void>();
  let version = 0;
  const on = (f: (why: string) => void) => { subs.add(f); return () => { subs.delete(f); }; };
  const emit = (why: string) => { cache.clear(); version++; subs.forEach((f) => { try { f(why); } catch (e) { console.error(e); } }); };

  const money = (v: number | null | undefined, opt?: { force?: boolean; sign?: boolean }) => {
    if (S.hide && !(opt && opt.force)) return "R$ •••";
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const s = (v < 0 ? "−" : "") + "R$ " + nf2.format(Math.abs(v));
    return opt && opt.sign && v > 0 ? "+" + s : s;
  };
  const moneyK = (v: number | null | undefined, opt?: { force?: boolean; sign?: boolean }) => {
    if (S.hide && !(opt && opt.force)) return "•••";
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const a = Math.abs(v);
    const s = a >= 1000 ? nf1.format(a / 1000) + "k" : nf0.format(a);
    return (v < 0 ? "−" : opt && opt.sign && v > 0 ? "+" : "") + "R$ " + s;
  };
  const fxText = (fx: Fx | null, withRate?: boolean) => {
    if (!fx || !fx[1] || fx[1] === "BRL" || fx[0] == null) return "";
    const nfx = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const nfr = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const sym = FX_SYM[fx[1]] || fx[1];
    const orig = S.hide ? sym + " •••" : sym + " " + nfx.format(fx[0]);
    return withRate && fx[2] ? orig + " a R$ " + nfr.format(fx[2]) : orig;
  };

  let compiled: CompiledRule[] = [];
  function recompile() {
    compiled = S.rules.filter((r) => r.enabled).map(compile).sort((a, b) => a.priority - b.priority || a.id - b.id);
  }
  function winner(t: Tx) {
    const sg = txSign(t.at, t.a);
    for (const r of compiled) {
      if (r.account_type && r.account_type !== t.at) continue;
      if (r.sign && r.sign !== sg) continue;
      if (matches(r, t.dn)) return r;
    }
    return null;
  }

  const compMonth = (t: Tx) => (t.m === "moradia" && t.c === "aluguel" && +t.d.slice(8) >= 25 ? nextM(t.d.slice(0, 7)) : t.d.slice(0, 7));

  function classifyAll() {
    recompile();
    for (const t of TX) {
      const w = winner(t);
      t.ruleWin = w ? w.id : null;
      t.m = t.m0; t.c = t.c0; t.rule = t.r0;
      t.src = S.overrides.has(t.id) ? "manual" : t.r0 != null ? "regra" : "auto";
      t.internal = t.m === "internal";
      t.flow = flowOf(t);
      t.flowSpend = t.flow === "gasto";
      t.flowP = flowProposed(t);
      t.cm = compMonth(t);
      t.refundOf = null; t.refundTax = false; t.refundExact = false;
    }
    pairReversals();
    pairCardPayments();
    markOwnSalary();
    matchRefunds();
    for (const t of TX) {
      const debit = t.at === "CREDIT" ? t.a > 0 : t.a < 0;
      t.dark = t.flowSpend && debit && !t.refundOf && !t.refundTax && (DARK.includes(t.m) || !t.m);
    }
  }

  const ONE_DAY = 864e5;
  const daysApart = (a: Tx, b: Tx) => Math.abs(Date.parse(a.d) - Date.parse(b.d)) / ONE_DAY;
  function neutralize(t: Tx) { t.flow = "interno"; t.flowSpend = false; t.flowP = "estornado"; }
  function pairReversals() {
    const bank = TX.filter((t) => t.at === "BANK" && !t.sw);
    const used = new Set<Tx>();
    for (const t of bank) {
      const estorno = t.a > 0 && t.m === "internal" && t.c === "estorno";
      const devOut = t.a < 0 && t.m === "renda" && t.c === "devolucao_pix";
      if (!estorno && !devOut) continue;
      const cents = Math.round(Math.abs(t.a) * 100);
      const mirror = bank.filter((x) => x !== t && !used.has(x) && Math.sign(x.a) === -Math.sign(t.a) && Math.round(Math.abs(x.a) * 100) === cents && Date.parse(x.d) <= Date.parse(t.d) && daysApart(x, t) <= (estorno ? 3 : 7)).pop();
      if (mirror && (devOut || mirror.flow !== "gasto")) {
        used.add(mirror); used.add(t);
        neutralize(mirror); neutralize(t);
        t.reversalOf = mirror; mirror.reversedBy = t;
        continue;
      }
      if (estorno) { t.flow = "gasto"; t.flowSpend = true; t.flowP = "gasto"; t.refundGeneric = true; }
    }
  }
  function pairCardPayments() {
    const cardPays = TX.filter((t) => t.at === "CREDIT" && t.k === "payment");
    for (const t of TX) {
      if (t.at !== "BANK" || t.sw) continue;
      if (t.a > 0 && (t.c === "credito_cartao" || t.c === "devolucao_saldo_credor")) { t.flow = "interno"; t.flowSpend = false; t.flowP = "fatura_paga"; continue; }
      if (t.a < 0 && t.flow === "interno" && t.flowP !== "fatura_paga" && cardPays.some((x) => x.d === t.d && Math.abs(Math.abs(x.a) + t.a) < 0.005)) t.flowP = "fatura_paga";
    }
  }
  function matchRefunds() {
    const debits = TX.filter((t) => t.at !== "CREDIT" && t.flow === "gasto" && t.a < 0);
    const purchases = TX.filter((t) => t.at === "CREDIT" && t.flow === "gasto" && t.a > 0);
    const left = new Map<Tx, number>();
    const room = (x: Tx) => (left.has(x) ? (left.get(x) as number) : Math.abs(x.a));
    const take = (x: Tx, v: number) => left.set(x, room(x) - v);
    for (const t of TX) {
      if (t.at !== "CREDIT" || t.flow !== "gasto" || t.a >= 0) continue;
      const day = Date.parse(t.d), cents = Math.round(-t.a * 100);
      const within = (x: Tx, days: number) => { const dx = Date.parse(x.d); return dx <= day && day - dx <= days * 864e5; };
      t.refundTax = /\biof\b/.test(t.dn);
      t.refundOf = null; t.refundExact = false;
      if (t.refundTax) continue;
      const key = t.dn.replace(/^(cancelamento|estorno|credito)\S*\s*(parcial|de|da|do|compra)?\s*/g, "").replace(/[^a-z0-9]/g, "").slice(0, 5);
      const exact = purchases.filter((x) => within(x, 60) && Math.round(x.a * 100) === cents && room(x) >= -t.a - 0.005).pop();
      const sameAll = key.length >= 3 ? purchases.filter((x) => within(x, 120) && x.dn.replace(/[^a-z0-9]/g, "").startsWith(key)) : [];
      const same = sameAll.filter((x) => room(x) >= -t.a - 0.005).pop() || sameAll.pop() || null;
      t.refundOf = exact || same || null;
      t.refundExact = !!t.refundOf;
      if (t.refundOf) { take(t.refundOf, -t.a); t.cm = t.refundOf.cm; }
    }
    for (const t of TX) {
      if (t.at === "CREDIT") continue;
      if (!(t.flow === "gasto" && t.a > 0)) continue;
      const day = Date.parse(t.d), cents = Math.round(t.a * 100);
      const within = (x: Tx, days: number) => { const dx = Date.parse(x.d); return dx <= day && day - dx <= days * 864e5; };
      const hit = debits.filter((x) => x.at === t.at && within(x, 40) && Math.round(-x.a * 100) === cents && room(x) >= t.a - 0.005).pop();
      t.refundExact = !!hit;
      t.refundOf = hit || null;
      if (hit) { take(hit, t.a); t.cm = hit.cm; }
    }
  }
  const REFUND_GROUP = new Set(["renda", "internal"]);
  const spendMega = (t: Tx) => (t.refundTax ? "taxas" : t.refundOf ? t.refundOf.m : REFUND_GROUP.has(t.m) ? "outros" : t.m) || "outros";
  const spendCat = (t: Tx) => (t.refundTax ? "iof" : t.refundOf ? t.refundOf.c : REFUND_GROUP.has(t.m) ? "devolucao" : t.c) || "outros";

  function markOwnSalary() {
    const salMonths = new Set(TX.filter((t) => t.flowP === "salario" && t.a > 0).map((t) => t.d.slice(0, 7)));
    for (const t of TX) {
      if (t.flowP !== "conta_sua_entrada" || t.src === "manual") continue;
      const m = t.d.slice(0, 7);
      const day = +t.d.slice(8), last = +monthEnd(m).slice(8);
      const payMonth = day <= 2 ? prevM(m) : m;
      if (salMonths.has(payMonth)) continue;
      const payday = Math.abs(day - 15) <= 2 || day >= last - 3 || day <= 2;
      if (payday && t.a >= 1000 && t.a <= 7000) t.flowP = "salario_conta_sua";
    }
  }

  const REFUND_CATS = new Set(["devolucao_pix", "devolucao", "ressarcimento"]);
  function isRefund(t: Tx) {
    if (t.at !== "BANK" || t.a <= 0 || t.sw || t.m === "internal") return false;
    if (t.m === "renda") return REFUND_CATS.has(t.c) && !CRYPTO_RE.test(t.ds);
    return t.m !== "pessoas";
  }
  function flowOf(t: Tx) {
    if (t.at === "BENEFIT") {
      if (t.m === "internal") return "interno";
      if (t.a > 0 && t.k === "deposit") return "beneficio";
      return t.a !== 0 ? "gasto" : "zero";
    }
    if (t.at === "BANK") {
      if (t.sw) return "sweep";
      if (t.m === "emprestimo" || S.loans.has(t.id)) return "emprestimo";
      if (t.m === "internal") return "interno";
      if (isRefund(t)) return "gasto";
      return t.a > 0 ? "renda" : "gasto";
    }
    if (t.m === "internal") return "interno";
    return t.a !== 0 ? "gasto" : "zero";
  }
  function flowProposed(t: Tx) {
    const f = flowOf(t);
    if (f === "emprestimo") return t.a < 0 ? "emprestou" : "devolveram";
    if (t.at === "BANK" && !t.sw) {
      if (f === "interno") {
        if (t.a < 0 && (CRYPTO.includes(t.c) || BROKER.includes(t.c))) return CRYPTO.includes(t.c) ? "cripto" : "corretora";
        if (t.a < 0 && t.c === "transferencia_propria") return "conta_sua_saida";
        if (t.a > 0 && t.c === "transferencia_propria") return "conta_sua_entrada";
        if (t.a > 0 && CRYPTO.includes(t.c)) return "voltou";
        if (t.a > 0 && (t.c === "estorno" || BROKER.includes(t.c)) && CRYPTO_RE.test(t.ds)) return "voltou";
        if (t.a > 0 && BROKER.includes(t.c)) return "voltou";
        if (t.a > 0 && t.c === "estorno") return "estorno";
        if (t.a < 0 && t.c === "pagamento_cartao") return "fatura_paga";
        return "interno";
      }
      if (f === "renda") {
        if (t.c === "credito_cartao") return "fatura_paga";
        if (t.c === "rendimento_cdb") return "rendimento";
        if (CRYPTO_RE.test(t.ds)) return "voltou";
        if (t.c === "salario") return "salario";
        return "renda_outra";
      }
    }
    return f;
  }

  function docsFor() {
    const ex = new Map<string, Doc>(), fa = new Map<string, Doc>();
    for (const d of DOCS) {
      if (d.y == null || d.mo == null) continue;
      const k = d.y + "-" + String(d.mo).padStart(2, "0");
      if (d.t === "extrato") ex.set(k, d); else if (d.t === "fatura") fa.set(k, d);
    }
    return { ex, fa };
  }

  const coverage = (): Coverage => memo("cov", () => {
    const { ex, fa } = docsFor();
    if (!ex.size) return { months: [], incomplete: [], ex, fa };
    const all = [...ex.keys(), ...fa.keys()].sort();
    let m = all[0];
    const last = [...ex.keys()].sort().pop() as string;
    const cardFrom = fa.size ? [...fa.keys()].sort()[0] : null;
    const out: CovMonth[] = [];
    while (m <= last) {
      const miss: { k: string; m: string }[] = [];
      if (!ex.has(m)) miss.push({ k: "extrato", m });
      const cardNA = !cardFrom || m < cardFrom;
      if (!cardNA && !fa.has(m)) miss.push({ k: "fatura_mes", m });
      if (!cardNA && !fa.has(nextM(m))) miss.push({ k: "fatura_seguinte", m: nextM(m) });
      out.push({ month: m, miss, complete: !miss.length, card: cardNA ? "na" : !miss.some((x) => x.k !== "extrato") ? "ok" : miss.filter((x) => x.k !== "extrato").length === 2 ? "sem" : "parcial" });
      m = nextM(m);
    }
    return { months: out, incomplete: out.filter((x) => !x.complete), ex, fa, first: all[0], last };
  });
  const monthCov = (m: string) => coverage().months.find((x) => x.month === m) || null;
  const covReason = (c: CovMonth | null) => {
    if (!c || c.complete) return "";
    const kinds = c.miss.map((x) => x.k);
    const parts: string[] = [];
    if (kinds.includes("extrato")) parts.push("falta o extrato");
    const card = kinds.filter((k) => k !== "extrato");
    const mm = c.month.slice(5);
    if (card.length === 2) parts.push("sem dados do cartão");
    else if (card[0] === "fatura_mes") parts.push("falta a fatura que fecha em " + mLabel(c.month) + ": compras no cartão até ~12/" + mm + " não aparecem");
    else if (card[0] === "fatura_seguinte") parts.push("falta a fatura que fecha em " + mLabel(nextM(c.month)) + ": compras no cartão a partir de ~13/" + mm + " não aparecem");
    return parts.join("; ");
  };
  const pending = (): Pending[] => memo("pend", () => {
    const { ex, fa } = coverage();
    const out: Pending[] = [];
    if (ex.size) {
      let m = nextM([...ex.keys()].sort().pop() as string);
      while (monthEnd(m) < S.today) { out.push({ k: "extrato", label: "extrato de " + mLong(m), why: "o mês já fechou", where: "site do Itaú → box documentos → Extrato mensal consolidado" }); m = nextM(m); }
      if (m <= S.today.slice(0, 7)) out.push({ k: "extrato_futuro", label: "extrato de " + mLong(m), why: "sai depois de " + dLabel(monthEnd(m)), where: "site do Itaú", later: true });
    }
    if (fa.size) {
      const latest = [...fa.keys()].sort().pop() as string;
      let close: string | undefined = ((fa.get(latest) as Doc).s || {}).next_close_estimated;
      let guard = 0;
      while (close && close <= S.today && guard++ < 24) {
        out.push({ k: "fatura", label: "fatura que fecha em " + dLabel(close), why: "já fechou", where: "app do Itaú → Cartões → Acessar faturas" });
        const [y, mo, da] = close.split("-").map(Number);
        const nm = nextM(y + "-" + String(mo).padStart(2, "0"));
        close = nm + "-" + String(Math.min(da, +monthEnd(nm).slice(8))).padStart(2, "0");
      }
      if (close) out.push({ k: "fatura_futura", label: "fatura que fecha em " + dLabel(close), why: "ainda não fechou", where: "app do Itaú", later: true });
    }
    return out;
  });

  const recon = (doc: Doc): Recon => {
    const s = doc.s || {};
    const txs = TX.filter((t) => t.doc === doc.i);
    const rows: ReconRow[] = [];
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const row = (label: string, expected: number | null | undefined, computed: number, hint: string, unit?: string) => {
      const e = expected === null || expected === undefined ? null : r2(+expected);
      const c = r2(computed);
      rows.push({ label, expected: e, computed: c, ok: e === null ? null : Math.abs(e - c) < 0.005, diff: e === null ? 0 : r2(c - e), hint, unit: unit || "brl" });
    };
    if (doc.t === "extrato") {
      let rc = 0, rd = 0, sc = 0, sd = 0;
      for (const t of txs) { if (t.sw) { if (t.a > 0) sc += t.a; else sd -= t.a; } else { if (t.a > 0) rc += t.a; else rd -= t.a; } }
      row("soma das entradas", s.entradas_total, rc, "sem o dinheiro que voltou do CDB automático");
      row("soma das saídas", s.saidas_total, rd, "sem o dinheiro que foi pro CDB automático");
      row("soma do que foi pro CDB (automático)", s.sweep_debit_total, sd, "");
      row("soma do que voltou do CDB (automático)", s.sweep_credit_total, sc, "");
      if (s.opening_balance != null && s.closing_balance != null) row("saldo inicial + entradas − saídas = saldo final", s.closing_balance, +s.opening_balance + rc - rd, "");
    } else if (doc.t === "swile") {
      let cr = 0, db = 0;
      for (const t of txs) { if (t.a > 0) cr += t.a; else db -= t.a; }
      row("movimentos lidos = descrições lidas", s.n_descriptions, s.n_movements, "o PDF imprime valores e descrições em páginas separadas; são pareados pela ordem", "n");
      row("lançamentos importados", s.n_movements, txs.length, "um movimento que outro PDF do Swile já trouxe fica com aquele PDF", "n");
      row("soma dos créditos (benefício e estornos)", s.credits_total, cr, "");
      row("soma dos débitos", s.debits_total, db, "");
      row("saldo nunca fica negativo (menor saldo)", 0, Math.min(0, +(s.min_running_balance || 0)), "o PDF não imprime saldo; ele é a soma dos movimentos a partir de zero");
    } else {
      let dom = 0, intl = 0, pay = 0, iofLines = 0;
      for (const t of txs) { if (t.k === "payment") pay += t.a; else if (t.k === "iof") iofLines += t.a; else if (t.intl) intl += t.a; else dom += t.a; }
      const iof = +(s.iof_repasse || 0);
      row("soma dos lançamentos nacionais", s.domestic_subtotal, dom, "compras em reais");
      const intlCred = +(s.international_credits || 0);
      row("soma dos lançamentos internacionais", s.international_subtotal == null ? null : +s.international_subtotal - intlCred, intl, "compras em dólar convertidas, sem o IOF" + (intlCred ? "; o subtotal impresso não inclui " + money(intlCred) + " de créditos internacionais" : ""));
      if (iof || iofLines) row("IOF lançado = IOF do resumo", iof, iofLines, "o 'repasse de IOF' vira uma linha de gasto na data do fechamento");
      row("soma dos pagamentos", s.payment_amount, pay, "o que você pagou da fatura anterior");
      if (s.current_charges != null) row("nacional + internacional + IOF = lançamentos atuais", s.current_charges, dom + intl + iof, "o total que o banco imprime");
    }
    const bad = rows.filter((r) => r.ok === false);
    return { rows, ok: !bad.length, bad, txs };
  };
  const docStatus = () => memo("docstatus", () => DOCS.map((d) => ({ d, r: recon(d) })));

  const loansOpen = (upTo?: string) => {
    const per: Record<string, { who: string; open: number; since: string }> = {};
    for (const t of TX) {
      if (t.flow !== "emprestimo" || (upTo && t.d > upTo)) continue;
      const who = t.m === "emprestimo" ? t.c : "marcados como a receber";
      const p = per[who] || (per[who] = { who, open: 0, since: t.d });
      p.open -= t.a;
    }
    return Object.values(per).filter((p) => p.open > 0.005).sort((a, b) => b.open - a.open);
  };
  const txOfMonth = (m: string) => memo("tom:" + m, () => TX.filter((t) => t.d.startsWith(m)));
  const txOfComp = (m: string) => memo("toc:" + m, () => TX.filter((t) => t.cm === m));

  const agg = (m: string): Agg => memo("agg:" + m, () => {
    const txs = m === "*" ? TX : txOfMonth(m);
    const a = { m, inc: 0, spend: 0, card: 0, bank: 0, vale: 0, valeIn: 0, dark: 0, darkN: 0, cdbInt: 0, salary: 0, flows: {}, bankFlows: {}, byMega: {}, byCat: {}, n: txs.length, uncategorizedTx: [] } as unknown as Agg;
    for (const t of txs) {
      if (t.flow === "beneficio") a.inc += t.a;
      if (t.flow === "renda") { a.inc += t.a; if (t.c === "rendimento_cdb") a.cdbInt += t.a; if (t.c === "salario") a.salary += t.a; }
      const fp = t.flowP;
      if (fp && FLOWS[fp]) a.flows[fp] = (a.flows[fp] || 0) + (t.at === "CREDIT" ? -t.a : t.a);
      if (t.at === "BANK" && fp && FLOWS[fp]) a.bankFlows[fp] = (a.bankFlows[fp] || 0) + t.a;
    }
    for (const t of m === "*" ? TX : txOfComp(m)) {
      if (t.flow === "gasto") {
        const v = t.at === "CREDIT" ? t.a : -t.a;
        a.spend += v; if (t.at === "CREDIT") a.card += v; else if (t.at === "BENEFIT") a.vale += v; else a.bank += v;
        const mg = spendMega(t);
        a.byMega[mg] = (a.byMega[mg] || 0) + v;
        const ck = mg + "|" + spendCat(t);
        a.byCat[ck] = (a.byCat[ck] || 0) + v;
        if (t.dark) { a.dark += v; a.darkN++; a.uncategorizedTx.push(t); }
      }
    }
    a.net = a.inc - a.spend;
    const f = a.flows, bf = a.bankFlows;
    a.salaryOwn = f.salario_conta_sua || 0;
    a.valeIn = f.beneficio || 0;
    a.entrouP = (f.salario || 0) + a.salaryOwn + (f.renda_outra || 0) + (f.estorno || 0);
    a.rendP = f.rendimento || 0;
    a.ambIn = f.conta_sua_entrada || 0;
    a.voltou = f.voltou || 0;
    a.investido = -((f.cripto || 0) + (f.corretora || 0) + (f.conta_sua_saida || 0));
    a.cripto = -(f.cripto || 0);
    a.corretora = -(f.corretora || 0);
    a.contaSuaSaida = -(f.conta_sua_saida || 0);
    a.faturaPaga = -(bf.fatura_paga || 0);
    a.gastoConta = -(bf.gasto || 0);
    a.gastou = a.gastoConta + a.faturaPaga;
    a.investLiq = a.investido - a.voltou - a.ambIn;
    a.outrosInt = (bf.interno || 0) + (bf.estornado || 0);
    a.guardou = a.entrouP + a.rendP - a.gastou;
    a.emprestou = -(bf.emprestou || 0);
    a.devolveram = bf.devolveram || 0;
    a.emprestLiq = a.emprestou - a.devolveram;
    a.saldoVar = a.guardou - a.investLiq - a.emprestLiq + a.outrosInt;
    a.sobrouP = a.guardou;
    a.aporteLiq = a.investLiq;
    a.noIncome = a.entrouP + a.rendP < 1000;
    a.rate = a.noIncome ? null : Math.max(-1, Math.min(1, a.guardou / (a.entrouP + a.rendP)));
    return a;
  });

  const months = (): string[] => memo("months", () => {
    if (!TX.length) return [];
    const first = TX[0].d.slice(0, 7), last = TX[TX.length - 1].d.slice(0, 7);
    const out: string[] = []; let m = first;
    while (m <= last) { out.push(m); m = nextM(m); }
    return out;
  });
  const latestMonth = () => { const ms = months(); return ms.length ? ms[ms.length - 1] : null; };
  const latestDate = () => (TX.length ? TX[TX.length - 1].d : null);
  // Statements arrive after a month closes, so the newest transactions (card purchases, the meal card)
  // always belong to a month whose extrato does not exist yet. Questions and defaults anchor here.
  const closedMonth = (): string | null => coverage().last || latestMonth();
  const closedMonths = (): string[] => { const c = closedMonth(); return c ? months().filter((m) => m <= c) : []; };

  const balance = (m: string): Balance | null => {
    const { ex } = coverage();
    const d = ex.get(m);
    if (!d) return null;
    const s = d.s || {};
    return { open: s.opening_balance != null ? +s.opening_balance : null, close: s.closing_balance != null ? +s.closing_balance : null, openDate: s.opening_date, closeDate: s.closing_date, cdb: (s.cdb_snapshots || []).map((x: any) => ({ d: x.date, v: +x.cdb_balance })) };
  };
  const balanceSeries = () => memo("balser", () => {
    const out: { d: string; v: number }[] = [];
    for (const d of DOCS) if (d.t === "extrato") for (const x of (d.s.cdb_snapshots || [])) out.push({ d: x.date, v: +x.cdb_balance + (x.date < "2024-02-01" ? 10 : 1) });
    out.sort((a, b) => (a.d < b.d ? -1 : 1));
    return out;
  });

  const waterfall = (m: string): Waterfall => memo("wf:" + m, () => {
    const b = balance(m);
    const a = agg(m);
    const f = a.bankFlows;
    const bankGasto = -txOfMonth(m).filter((t) => t.at === "BANK" && t.flow === "gasto").reduce((s, t) => s + t.a, 0);
    const steps = [
      { k: "salario", label: "salário", v: f.salario || 0 },
      { k: "renda_outra", label: "outras entradas", v: (f.renda_outra || 0) + (f.estorno || 0) },
      { k: "rendimento", label: "rendimento do CDB", v: f.rendimento || 0 },
      { k: "salario_conta_sua", label: "salário (PIX da sua outra conta)", v: f.salario_conta_sua || 0 },
      { k: "conta_sua_entrada", label: "da sua conta em outro banco", v: f.conta_sua_entrada || 0 },
      { k: "voltou", label: "voltou dos investimentos", v: f.voltou || 0 },
      { k: "gasto", label: "gastos na conta", v: -bankGasto },
      { k: "fatura_paga", label: "fatura do cartão paga", v: f.fatura_paga || 0 },
      { k: "cripto", label: "enviado pra cripto", v: f.cripto || 0 },
      { k: "corretora", label: "enviado pra corretora", v: f.corretora || 0 },
      { k: "conta_sua_saida", label: "pra sua conta em outro banco", v: f.conta_sua_saida || 0 },
      { k: "emprestou", label: "emprestou", v: f.emprestou || 0 },
      { k: "devolveram", label: "te devolveram (empréstimo)", v: f.devolveram || 0 },
      { k: "interno", label: "outras movimentações entre contas", v: f.interno || 0 },
    ].filter((x) => Math.abs(x.v) >= 0.005);
    const sum = steps.reduce((s, x) => s + x.v, 0);
    const res = b && b.open != null && b.close != null ? Math.round((b.close - (b.open + sum)) * 100) / 100 : null;
    return { b, steps, sum, residual: res };
  });

  const filter = (txs: Tx[], F: Filter) => {
    const q = F.q ? norm(F.q) : null;
    return txs.filter((t) => {
      const day = F.comp ? t.cm + "-15" : t.d;
      if (F.from && day < F.from) return false;
      if (F.to && day > F.to) return false;
      if (F.acc && F.acc.length && !F.acc.includes(ACC_KEY[t.at])) return false;
      const mg = F.comp ? spendMega(t) : t.m || "outros", ct = F.comp ? spendCat(t) : t.c || "outros";
      if (F.megas && F.megas.length && !F.megas.includes(mg)) return false;
      if (F.cats && F.cats.length && !F.cats.includes(mg + "|" + ct)) return false;
      if (F.comp && !t.flowSpend) return false;
      if (F.flows && F.flows.length && !F.flows.includes(t.flowP)) return false;
      if (!F.internal && t.flow === "interno" && !(F.flows && F.flows.length) && F.rule == null) return false;
      if (!F.sweep && t.sw && F.rule == null) return false;
      if (F.dark && !t.dark) return false;
      if (F.rule != null && t.rule !== F.rule) return false;
      if (F.src && t.src !== F.src) return false;
      if (q && t.dn.indexOf(q) === -1 && norm(catLabel(t.m, t.c)).indexOf(q) === -1) return false;
      return true;
    });
  };
  const sortTx = (txs: Tx[], by: string, dir: string) => {
    const s = txs.slice();
    const d = dir === "asc" ? 1 : -1;
    if (by === "valor") s.sort((a, b) => (Math.abs(a.a) - Math.abs(b.a)) * d || (a.d < b.d ? 1 : -1));
    else if (by === "desc") s.sort((a, b) => a.ds.localeCompare(b.ds) * d);
    else if (by === "cat") s.sort((a, b) => catLabel(a.m, a.c).localeCompare(catLabel(b.m, b.c)) * d);
    else s.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.ix - b.ix) * d);
    return s;
  };
  const spendOf = (t: Tx) => (t.flow === "gasto" ? (t.at === "CREDIT" ? t.a : -t.a) : 0);

  const presetRange = (k: string, anchorMonth?: string | null) => {
    const am = anchorMonth || latestMonth();
    if (!am) return { from: null, to: null, label: "sem dados" };
    const back = (n: number) => { let m = am; for (let i = 1; i < n; i++) m = prevM(m); return m; };
    const to = monthEnd(am);
    const lab = (f: string) => mLabel(f) + (f === am ? "" : " → " + mLabel(am));
    if (k === "mes") return { from: am + "-01", to, label: mLong(am) };
    if (k === "3m") return { from: back(3) + "-01", to, label: lab(back(3)) };
    if (k === "6m") return { from: back(6) + "-01", to, label: lab(back(6)) };
    if (k === "12m") return { from: back(12) + "-01", to, label: lab(back(12)) };
    if (k === "ano") return { from: am.slice(0, 4) + "-01-01", to, label: "jan → " + mLabel(am) };
    return { from: null, to: null, label: "tudo (" + mLabel(months()[0]) + " → " + mLabel(am) + ")" };
  };

  const RANGE_KEYS = ["inc", "spend", "net", "dark", "darkN", "investido", "voltou", "entrouP", "rendP", "ambIn", "sobrouP", "card", "gastou", "guardou", "investLiq", "saldoVar", "faturaPaga", "gastoConta", "salaryOwn", "outrosInt", "emprestou", "devolveram", "emprestLiq", "vale", "valeIn"] as const;
  const rangeAgg = (from: string | null | undefined, to: string | null | undefined): RangeAgg => {
    const ms = months().filter((m) => (!from || monthEnd(m) >= from) && (!to || m + "-01" <= to));
    const t = { months: ms, incomplete: [] as CovMonth[] } as unknown as RangeAgg;
    for (const k of RANGE_KEYS) (t as any)[k] = 0;
    for (const m of ms) {
      const a = agg(m);
      for (const k of RANGE_KEYS) (t as any)[k] += a[k] as number;
      const c = monthCov(m); if (c && !c.complete) t.incomplete.push(c);
    }
    t.rate = t.inc > 0 ? t.net / t.inc : null;
    return t;
  };

  const confidence = (m: string) => {
    const c = monthCov(m);
    const a = agg(m);
    const issues: Issue[] = [];
    if (!c) issues.push({ sev: "err", k: "sem_extrato", t: "sem extrato de " + mLabel(m) });
    else if (c.miss.some((x) => x.k === "extrato")) issues.push({ sev: "err", k: "cobertura", t: "falta o extrato de " + mLabel(m) + ": os totais vão mudar" });
    else if (!c.complete) issues.push({ sev: "info", k: "cobertura", t: "os totais estão fechados (vêm do extrato); só as categorias do cartão estão incompletas: " + covReason(c) });
    if (a.salaryOwn > 0) issues.push({ sev: "info", k: "salario_provavel", t: moneyK(a.salaryOwn) + " de salário chegaram por PIX da sua conta em outro banco" });
    if (a.noIncome) issues.push({ sev: "warn", k: "sem_renda", t: "quase nada entrou no Itaú em " + mLabel(m) + " (" + moneyK(a.entrouP + a.rendP) + "), então 'sobrou' e a taxa não dizem nada" + (a.ambIn > 1000 ? "; " + moneyK(a.ambIn) + " vieram da sua conta em outro banco" : "") });
    if (a.darkN) issues.push({ sev: a.dark > 1000 ? "warn" : "info", k: "sem_destino", t: pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " somando " + moneyK(a.dark) });
    if (a.investido > 0) issues.push({ sev: "info", k: "investido", t: moneyK(a.investido) + " foram pra investimentos (cripto, corretora ou sua conta em outro banco)" });
    const wf = waterfall(m);
    if (wf.residual !== null && Math.abs(wf.residual) >= 0.01) issues.push({ sev: "err", k: "nao_bate", t: "o saldo não fecha: sobra " + money(wf.residual) + " sem explicação" });
    const ex = coverage().ex.get(m);
    if (ex) { const r = recon(ex); if (!r.ok) issues.push({ sev: "err", k: "recon", t: "o extrato não confere com o PDF (" + pl(r.bad.length, "soma não bate", "somas não batem") + ")" }); }
    const level = issues.some((x) => x.sev === "err") ? "baixa" : issues.some((x) => x.sev === "warn") ? "média" : "alta";
    return { level, issues, cov: c };
  };

  const previewRule = (r: { pattern: string; pattern_type: string; account_type: AccType | null; sign: string | null; priority?: number; is_internal?: boolean; mega: string; category: string }) => {
    if (!r.pattern) return { n: 0, txs: [] as Tx[], changes: 0, conflicts: [] as { rule: Rule | undefined; n: number }[] };
    const c = compile({ ...(r as unknown as Rule), pattern: (r.pattern || "").toLowerCase() });
    const hits = TX.filter((t) => ruleMatches(c, t));
    const prio = r.priority || 50;
    let changes = 0; const conflicts = new Map<number, number>();
    for (const t of hits) {
      if (S.overrides.has(t.id)) continue;
      const w = t.ruleWin != null ? S.rules.find((x) => x.id === t.ruleWin) : null;
      if (w && (w.priority < prio || (w.priority === prio && w.id < 1e9))) { conflicts.set(w.id, (conflicts.get(w.id) || 0) + 1); continue; }
      if ((r.is_internal ? "internal" : r.mega) !== t.m || r.category !== t.c) changes++;
    }
    return { n: hits.length, txs: hits, changes, conflicts: [...conflicts.entries()].map(([id, n]) => ({ rule: S.rules.find((x) => x.id === id), n })) };
  };
  const ruleStats = () => memo("rulestats", () => {
    const n = new Map<number, number>();
    for (const t of TX) if (t.rule != null) n.set(t.rule, (n.get(t.rule) || 0) + 1);
    const dup = new Map<string, number[]>();
    for (const r of S.rules) { const k = [r.pattern_type, r.pattern, r.account_type, r.sign].join("|"); dup.set(k, (dup.get(k) || []).concat(r.id)); }
    const shadowed = new Map<number, number>();
    for (const r of S.rules) {
      if (!r.enabled) continue;
      const c = compile(r);
      const hits = TX.filter((t) => ruleMatches(c, t));
      if (hits.length && !n.get(r.id)) shadowed.set(r.id, hits.length);
    }
    return { matches: n, dups: [...dup.values()].filter((x) => x.length > 1), shadowed };
  });

  const csv = (txs: Tx[]) => {
    const esc = (s: unknown) => { const v = String(s == null ? "" : s); return '"' + (/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"'; };
    const lines = ["data,conta,valor,fluxo,grupo,categoria,origem,descricao"];
    const flowName = (t: Tx) => (t.flowP === "sweep" ? "vai-e-vem automático do CDB" : t.flowP === "gasto" ? "gasto" : FLOWS[t.flowP] ? FLOWS[t.flowP].label : t.flowP);
    const srcName: Record<string, string> = { manual: "à mão", regra: "regra", auto: "automática" };
    for (const t of txs) lines.push([esc(t.d), esc(ACC_LABEL[t.at]), t.a.toFixed(2), esc(flowName(t)), esc(megaLabel(t.m)), esc(catLabel(t.m, t.c)), esc(srcName[t.src] || t.src), esc(t.ds)].join(","));
    return lines.join("\n");
  };

  const events = (): Event[] => memo("events", () => {
    const ev: Event[] = [];
    for (const t of TX) {
      if ((t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000) ev.push({ d: t.d, k: "salario", v: t.a, t });
      else if (t.m === "moradia" && t.c === "aluguel") ev.push({ d: t.d, k: "aluguel", v: t.a, t });
      else if ((t.flowP === "cripto" || t.flowP === "corretora" || t.flowP === "conta_sua_saida") && t.a < -300) ev.push({ d: t.d, k: "investido", v: t.a, t });
      else if (t.flowP === "voltou" && t.a > 300) ev.push({ d: t.d, k: "voltou", v: t.a, t });
      else if (t.flow === "gasto" && spendOf(t) > 1500) ev.push({ d: t.d, k: "grande", v: -spendOf(t), t });
    }
    return ev;
  });

  function load(D: Bundle) {
    RAW = D;
    TX = D.tx.map((r, ix) => ({ ix, id: r[0], d: r[1], at: AT[r[2]] || "BANK", a: r[3], m0: r[4] || "outros", c0: r[5] || "outros", r0: r[6], ds: r[7] || "", sw: !!r[8], ji: !!r[9], k: r[10], intl: !!r[11], fx: r[12], doc: r[13], b: r[14] }) as Tx);
    for (const t of TX) t.dn = norm(t.ds);
    DOCS = D.docs.map((d, i) => ({ ...d, i }));
    S.rules = D.rules.map((r) => ({ ...r }));
    S.overrides = new Map((D.overrides || []).map((o) => [o.id, o]));
    S.notes = new Map((D.overrides || []).filter((o) => o.note).map((o) => [o.id, o.note as string]));
    S.loans = new Map((D.loans || []).map((id) => [id, true]));
    S.closed = new Set((D.closed || []).map((c) => c.m));
    S.caveat = new Set((D.closed || []).filter((c) => c.caveat).map((c) => c.m));
    S.plan = Object.assign({ cdb: null, btc: null, floor: null, rent: null, fireMonthly: null }, D.plan || {}, { budgets: D.budgets || {} }) as Plan;
    S.today = D.today || S.today;
    S.user = D.user || null;
    S.lock = !D.can_write;
    S.snaps = (D.snaps || []).map((x) => ({ source: x.source, asset: x.asset, v: +x.value_brl, d: x.taken_at, note: x.note || null }));
    cache.clear();
    classifyAll();
  }

  const api = async (method: string, path: string, body?: unknown): Promise<WriteResult> => {
    const res = await fetch(path, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    let data: any = null;
    try { data = await res.json(); } catch { /* not json */ }
    if (!res.ok) return { ok: false, why: (data && (data.detail || data.error)) || "o servidor recusou (" + res.status + ")" };
    return Object.assign({ ok: true }, data || {});
  };
  const reload = async () => {
    const res = await fetch("/api/bundle", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error("o servidor respondeu " + res.status + (res.status === 403 ? ": entre pelo login" : ""));
    load(await res.json());
    emit("reload");
  };
  const snapshot = () => new Map(TX.map((t) => [t.id, t.m + "|" + t.c]));
  const changedSince = (snap: Map<string, string>) => TX.filter((t) => snap.get(t.id) !== t.m + "|" + t.c).length;
  const write = async (method: string, path: string, body: unknown, label?: string): Promise<WriteResult> => {
    if (S.lock) return { ok: false, why: "somente leitura: entre pra editar" };
    const snap = snapshot();
    let r: WriteResult;
    try { r = await api(method, path, body); } catch { return { ok: false, why: "sem conexão com o servidor; tente de novo" }; }
    if (!r.ok) return r;
    try { await reload(); } catch { return { ok: false, why: "gravei, mas não consegui recarregar a página: atualize" }; }
    r.changed = changedSince(snap);
    if (label) S.log.unshift({ when: Date.now(), t: label + (r.changed ? " · " + pl(r.changed, "lançamento mudou", "lançamentos mudaram") : "") });
    return r;
  };
  const categorize = async (ids: string[], body: Record<string, any>): Promise<WriteResult> => {
    if (body.mode === "rule") {
      if (ids.length) return write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", body, "regra criada");
      const r = await write("POST", "/api/rules", body, "regra criada");
      if (r.ok) r.affected = r.changed;
      return r;
    }
    if (body.mode === "clear") return write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", { mode: "clear" }, "manual desfeito");
    if (ids.length === 1) { const r = await write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", Object.assign({}, body, { mode: "once" }), "categorizado à mão"); if (r.ok) r.affected = 1; return r; }
    const r = await write("POST", "/api/transactions/bulk_categorize", { ids, mega: body.mega, category: body.category, is_internal: body.is_internal || null }, "categorizados à mão: " + ids.length);
    if (r.ok) r.affected = ids.length;
    return r;
  };
  const ruleOp = async (op: "toggle" | "delete" | "edit", id: number, patch?: Record<string, unknown>) => {
    const r = S.rules.find((x) => x.id === id);
    if (!r) return { ok: false, why: "regra não encontrada" } as WriteResult;
    let res: WriteResult;
    if (op === "toggle") res = await write("PATCH", "/api/rules/" + id, { enabled: !r.enabled }, "regra #" + id + (r.enabled ? " desligada" : " ligada"));
    else if (op === "delete") res = await write("DELETE", "/api/rules/" + id, null, "regra #" + id + " apagada");
    else res = await write("PATCH", "/api/rules/" + id, patch, "regra #" + id + " editada");
    if (res.ok) res.changed = res.changed || 0;
    return res;
  };

  return {
    S,
    get TX() { return TX; },
    get DOCS() { return DOCS; },
    get RAW() { return RAW; },
    get version() { return version; },
    on, emit, load, reload, api, write,
    money, moneyK, fxText, pct, int, pl,
    megaLabel, catLabel, catName, catFromLabel, mLabel, mLong, dLabel, dShort, nextM, prevM, monthEnd, norm,
    compile, ruleMatches, txSign, suggestPattern,
    spendMega, spendCat, spendOf, compMonth,
    coverage, monthCov, covReason, pending, recon, docStatus, loansOpen, txOfMonth, txOfComp, agg, months, latestMonth, latestDate, closedMonth, closedMonths,
    balance, balanceSeries, waterfall, filter, sortTx, presetRange, rangeAgg, confidence, previewRule, ruleStats, csv, events,
    categorize, ruleOp,
    recategorizeAll: async () => { const r = await write("POST", "/api/recategorize", null, "recategorizado"); if (r.ok) { r.n = r.updated; r.skipped = r.skipped_overrides; } return r; },
    closeMonth: (m: string, closed: boolean, caveat?: boolean) => write("PUT", "/api/months/" + m + "/close", { closed, caveat: !!caveat }, mLabel(m) + (closed ? " fechado" : " reaberto")),
    savePlan: (plan: Record<string, number | null>) => write("PUT", "/api/plan", plan, "metas salvas"),
    saveBudget: (mega: string, amount: number | null) => write("PUT", "/api/budgets/" + encodeURIComponent(mega), { amount: amount || null }, "limite de " + megaLabel(mega) + " salvo"),
    saveSnapshot: (snap: { source: string; asset: string | null; value_brl: string; taken_at: string }) => write("POST", "/api/snapshots", snap, "saldo " + (snap.asset ? snap.asset + " " : "") + String(snap.source || "").toUpperCase() + " atualizado"),
    loanMark: (id: string) => write("POST", "/api/loans/toggle", { tx_id: id }, "empréstimo marcado/desmarcado"),
    reclassify: classifyAll,
  };
}

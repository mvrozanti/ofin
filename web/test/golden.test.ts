// The old browser kernel (static/kernel.js) is the oracle: it reconciled every month to the
// cent against the extratos. This runs it and the TypeScript port on the same bundle and
// requires identical output. OFIN_BUNDLE=<path to a saved /api/bundle> runs it on real data.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
import { createKernel } from "../src/kernel/kernel.ts";
import { makeBundle } from "./fixture.ts";
import type { Bundle } from "../src/kernel/types.ts";

const OLD = fileURLToPath(new URL("./oracle/kernel.js", import.meta.url));

async function oldKernel(bundle: Bundle): Promise<any> {
  const store = new Map<string, string>();
  const window: any = {};
  const ctx = vm.createContext({
    window, console, Intl, Date, Map, Set, Math, JSON, Object, Array, String, Number, RegExp, Promise, isFinite, Error,
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    fetch: async () => ({ ok: true, status: 200, json: async () => structuredClone(bundle) }),
  });
  vm.runInContext(readFileSync(OLD, "utf8"), ctx, { filename: "kernel.js" });
  await window.K.ready;
  return window.K;
}

function newKernel(bundle: Bundle) {
  const k = createKernel();
  k.load(structuredClone(bundle));
  return k;
}

const idOf = (t: any) => (t ? t.id : null);
const clean = (v: any): any => JSON.parse(JSON.stringify(v, (key, x) => {
  if (x instanceof Map) return Object.fromEntries([...x.entries()].map(([k, y]) => [String(k), y]));
  if (x instanceof Set) return [...x];
  if (x && typeof x === "object" && "dn" in x && "ix" in x) return "tx:" + x.id;
  if (key === "d" && x && typeof x === "object" && "i" in x) return "doc:" + x.i;
  return x;
}));

function snapshot(K: any) {
  const out: Record<string, any> = {};
  out.tx = K.TX.map((t: any) => [t.id, t.flow, t.flowP, t.flowSpend, t.cm, t.dark, idOf(t.refundOf), t.refundTax, t.refundExact, t.src, t.ruleWin, !!t.refundGeneric, idOf(t.reversalOf), idOf(t.reversedBy)]);
  const months = K.months();
  out.months = months;
  out.agg = Object.fromEntries([...months, "*"].map((m: string) => [m, clean(K.agg(m))]));
  out.coverage = clean(K.coverage());
  out.pending = clean(K.pending());
  out.docStatus = clean(K.docStatus().map((x: any) => ({ i: x.d.i, ok: x.r.ok, rows: x.r.rows, n: x.r.txs.length })));
  // The old kernel said "este mês"; the port names the month. Only that wording may differ.
  const named = (t: string, m: string) => t.replace("sem extrato deste mês", "sem extrato de " + K.mLabel(m)).replace("falta o extrato deste mês:", "falta o extrato de " + K.mLabel(m) + ":").replace("no Itaú este mês (", "no Itaú em " + K.mLabel(m) + " (");
  out.confidence = Object.fromEntries(months.map((m: string) => { const c = clean(K.confidence(m)); return [m, { ...c, issues: c.issues.map((i: any) => ({ ...i, t: named(i.t, m) })) }]; }));
  out.waterfall = Object.fromEntries(months.map((m: string) => [m, clean(K.waterfall(m))]));
  out.balanceSeries = clean(K.balanceSeries());
  out.loans = clean(K.loansOpen());
  out.loansMid = clean(K.loansOpen("2026-07-31"));
  out.events = clean(K.events());
  out.ruleStats = clean(K.ruleStats());
  out.ranges = ["mes", "3m", "6m", "12m", "ano", "tudo"].map((p) => { const r = K.presetRange(p, months[months.length - 3]); return [r, clean(K.rangeAgg(r.from, r.to))]; });
  out.filters = [
    { internal: true }, { dark: true }, { q: "uber" }, { acc: ["cartao"], megas: ["alimentacao"] }, { flows: ["cripto", "voltou"], internal: true },
    { comp: true, from: "2025-01-01", to: "2025-12-31", megas: ["moradia"] }, { rule: 2 }, { src: "manual" }, { sweep: true, from: "2026-01-01" },
    { cats: ["alimentacao|restaurante"], comp: true },
  ].map((F) => K.filter(K.TX, F).map(idOf));
  out.sorts = [["valor", "desc"], ["desc", "asc"], ["cat", "desc"], ["data", "asc"]].map(([b, d]) => K.sortTx(K.TX.slice(0, 200), b, d).map(idOf));
  out.previews = [
    { pattern: "restaurante", pattern_type: "contains", account_type: null, sign: null, priority: 50, mega: "alimentacao", category: "restaurante" },
    { pattern: "pix transf", pattern_type: "startswith", account_type: "BANK", sign: "debit", priority: 1, mega: "pessoas", category: "pix_pessoa" },
    { pattern: "uber", pattern_type: "contains", account_type: null, sign: null, priority: 70, is_internal: true, mega: "internal", category: "x" },
  ].map((r) => { const p = K.previewRule(r); return { n: p.n, changes: p.changes, txs: p.txs.map(idOf), conflicts: p.conflicts.map((c: any) => [c.rule && c.rule.id, c.n]) }; });
  out.csv = K.csv(K.TX.slice(0, 300));
  out.labels = K.TX.slice(0, 400).map((t: any) => [K.megaLabel(t.m), K.catLabel(t.m, t.c), K.spendMega(t), K.spendCat(t), K.spendOf(t), K.fxText(t.fx, true)]);
  out.balances = months.map((m: string) => clean(K.balance(m)));
  out.covReasons = K.coverage().months.map((c: any) => K.covReason(c));
  return clean(out);
}

const bundles: [string, () => Bundle][] = [["synthetic", () => makeBundle(7)], ["synthetic-2", () => makeBundle(1234)]];
if (process.env.OFIN_BUNDLE) bundles.push(["real", () => JSON.parse(readFileSync(process.env.OFIN_BUNDLE as string, "utf8"))]);

for (const [name, make] of bundles) {
  test(`port matches the old kernel: ${name}`, async () => {
    const bundle = make();
    const a = snapshot(await oldKernel(bundle));
    const b = snapshot(newKernel(bundle));
    for (const key of Object.keys(a)) assert.deepStrictEqual(b[key], a[key], `${name}: ${key} differs`);
  });
}

test("the fixture reaches the branches it is meant to", () => {
  const k = newKernel(makeBundle(7));
  const flows = new Set(k.TX.map((t) => t.flowP));
  for (const f of ["salario", "salario_conta_sua", "conta_sua_entrada", "conta_sua_saida", "rendimento", "cripto", "corretora", "voltou", "fatura_paga", "emprestou", "devolveram", "estornado", "beneficio", "gasto", "sweep"]) assert.ok(flows.has(f), "missing flow " + f);
  assert.ok(k.TX.some((t) => t.refundOf && t.at === "CREDIT"), "card refund paired");
  assert.ok(k.TX.some((t) => t.refundOf && t.at === "BANK"), "bank refund paired");
  assert.ok(k.TX.some((t) => t.refundTax), "IOF refund");
  assert.ok(k.TX.some((t) => t.refundGeneric), "unpaired estorno");
  assert.ok(k.TX.some((t) => t.cm !== t.d.slice(0, 7)), "rent paid early");
  assert.ok(k.TX.some((t) => t.dark), "uncategorized spending");
  assert.ok(k.docStatus().some((x) => !x.r.ok), "a document that does not reconcile");
  assert.ok(k.coverage().incomplete.length > 0, "incomplete months");
  assert.ok(k.loansOpen().length > 0, "open loans");
  assert.equal(k.latestMonth(), "2026-12", "the newest transactions are in a month with no extrato yet");
  assert.equal(k.closedMonth(), "2026-11", "questions anchor on the last month that has an extrato");
  assert.ok(!k.closedMonths().includes("2026-12"));
  for (const m of k.months()) {
    const w = k.waterfall(m);
    if (w.residual !== null) assert.equal(Math.abs(w.residual), 0, "balance closes in " + m);
  }
});

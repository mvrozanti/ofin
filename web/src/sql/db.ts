// The SQL tab and Pergunte query a SQLite database built in the browser from the kernel's
// classified data, so a query sees exactly the flows, refunds and months the Perguntas use.
// Nothing here can write to the server: the database lives in this tab's memory.
import initSqlJs from "sql.js";
import type { Database, SqlJsStatic } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { K } from "../store.ts";
import { ACC_KEY, FLOWS } from "../kernel/kernel.ts";

export interface Column { name: string; type: string; note: string }
export interface Table { name: string; note: string; columns: Column[] }

export const SCHEMA: Table[] = [
  { name: "lancamentos", note: "um lançamento por linha (conta, cartão e vale-refeição), já classificado como o ofin classifica", columns: [
    { name: "id", type: "TEXT", note: "" },
    { name: "data", type: "TEXT", note: "AAAA-MM-DD, data do lançamento (cartão: data da compra)" },
    { name: "mes", type: "TEXT", note: "AAAA-MM da data" },
    { name: "mes_gasto", type: "TEXT", note: "AAAA-MM a que o gasto se refere (aluguel pago no dia 25+ conta no mês seguinte; devolução conta no mês da compra)" },
    { name: "conta", type: "TEXT", note: "'conta', 'cartao' ou 'vale'" },
    { name: "valor", type: "REAL", note: "R$ como a conta vê: positivo entrou, negativo saiu (compra no cartão é negativa)" },
    { name: "descricao", type: "TEXT", note: "como o banco imprimiu" },
    { name: "fluxo", type: "TEXT", note: "o papel do lançamento: gasto, salario, salario_conta_sua, renda_outra, rendimento, estorno, beneficio, fatura_paga, cripto, corretora, conta_sua_saida, conta_sua_entrada, voltou, emprestou, devolveram, interno, estornado, sweep" },
    { name: "fluxo_nome", type: "TEXT", note: "o fluxo em português" },
    { name: "gasto", type: "REAL", note: "R$ positivo quando é gasto, negativo quando é devolução, 0 no resto; somar isto dá os gastos por categoria" },
    { name: "grupo", type: "TEXT", note: "grupo (mega) do gasto, já com devoluções no grupo da compra; ex.: alimentacao, moradia, transporte" },
    { name: "grupo_nome", type: "TEXT", note: "o grupo em português" },
    { name: "categoria", type: "TEXT", note: "categoria dentro do grupo; ex.: mercado, aluguel, uber" },
    { name: "categoria_nome", type: "TEXT", note: "a categoria em português" },
    { name: "sem_categoria", type: "INTEGER", note: "1 se é gasto sem categoria" },
    { name: "origem", type: "TEXT", note: "'manual', 'regra' ou 'auto'" },
    { name: "regra", type: "INTEGER", note: "id da regra que decidiu, se houver" },
    { name: "cdb_automatico", type: "INTEGER", note: "1 no vai-e-vem automático do CDB (não conta pra nada)" },
    { name: "internacional", type: "INTEGER", note: "1 em compra internacional" },
    { name: "moeda", type: "TEXT", note: "moeda original de compra internacional" },
    { name: "valor_moeda", type: "REAL", note: "valor na moeda original" },
  ] },
  { name: "meses", note: "um mês por linha, com a equação do mês (entrou = gastou + investiu + emprestou + saldo_variou)", columns: [
    { name: "mes", type: "TEXT", note: "AAAA-MM" },
    { name: "entrou", type: "REAL", note: "salário, outras entradas e rendimento do CDB" },
    { name: "salario", type: "REAL", note: "salário (inclui o que chegou por PIX da sua outra conta)" },
    { name: "rendimento", type: "REAL", note: "rendimento do CDB" },
    { name: "gastou", type: "REAL", note: "o que saiu da conta pra gastar: débitos + fatura paga" },
    { name: "fatura_paga", type: "REAL", note: "fatura do cartão paga no mês" },
    { name: "investiu", type: "REAL", note: "foi pra investimentos menos o que voltou" },
    { name: "foi_pra_investimentos", type: "REAL", note: "" },
    { name: "voltou_dos_investimentos", type: "REAL", note: "" },
    { name: "emprestou", type: "REAL", note: "emprestou menos o que devolveram" },
    { name: "sobrou", type: "REAL", note: "entrou − gastou" },
    { name: "taxa_poupanca", type: "REAL", note: "sobrou ÷ entrou, de −1 a 1; nulo se entrou menos de R$ 1k" },
    { name: "saldo_variou", type: "REAL", note: "quanto o saldo do Itaú mudou" },
    { name: "saldo_inicial", type: "REAL", note: "pelo extrato" },
    { name: "saldo_final", type: "REAL", note: "pelo extrato" },
    { name: "gastos_por_categoria", type: "REAL", note: "soma dos gastos com o cartão pela data da compra (igual a SUM(gasto) por mes_gasto)" },
    { name: "gasto_cartao", type: "REAL", note: "" },
    { name: "gasto_conta", type: "REAL", note: "" },
    { name: "gasto_vale", type: "REAL", note: "" },
    { name: "vale_recebido", type: "REAL", note: "" },
    { name: "sem_categoria", type: "REAL", note: "R$ em gastos sem categoria" },
    { name: "fechado", type: "INTEGER", note: "1 se o extrato do mês está no ofin; com 0, entrou, gastou, sobrou e as outras colunas da conta são nulas e só há compras do cartão e do vale" },
    { name: "completo", type: "INTEGER", note: "1 se extrato e as duas faturas do mês estão no ofin" },
    { name: "confianca", type: "TEXT", note: "'alta', 'média' ou 'baixa'" },
  ] },
  { name: "gastos", note: "gastos por mês e categoria (cartão pela data da compra), como as Perguntas mostram", columns: [
    { name: "mes", type: "TEXT", note: "AAAA-MM a que o gasto se refere" },
    { name: "grupo", type: "TEXT", note: "" }, { name: "grupo_nome", type: "TEXT", note: "" },
    { name: "categoria", type: "TEXT", note: "" }, { name: "categoria_nome", type: "TEXT", note: "" },
    { name: "valor", type: "REAL", note: "R$" },
  ] },
  { name: "documentos", note: "os PDFs importados", columns: [
    { name: "id", type: "TEXT", note: "" }, { name: "tipo", type: "TEXT", note: "'extrato', 'fatura' ou 'swile'" }, { name: "ano", type: "INTEGER", note: "" }, { name: "mes", type: "INTEGER", note: "" },
    { name: "arquivo", type: "TEXT", note: "" }, { name: "confere", type: "INTEGER", note: "1 se a soma das linhas bate com o total impresso" },
  ] },
  { name: "regras", note: "as regras de categoria", columns: [
    { name: "id", type: "INTEGER", note: "" }, { name: "ordem", type: "INTEGER", note: "menor decide primeiro" }, { name: "tipo", type: "TEXT", note: "contains, startswith, exact, regex" },
    { name: "padrao", type: "TEXT", note: "" }, { name: "conta", type: "TEXT", note: "" }, { name: "sentido", type: "TEXT", note: "credit ou debit" }, { name: "grupo", type: "TEXT", note: "" },
    { name: "categoria", type: "TEXT", note: "" }, { name: "ligada", type: "INTEGER", note: "" }, { name: "lancamentos", type: "INTEGER", note: "quantos lançamentos ela decide" },
  ] },
];

export function schemaText() {
  return SCHEMA.map((t) => "TABLE " + t.name + " -- " + t.note + "\n" + t.columns.map((c) => "  " + c.name + " " + c.type + (c.note ? "  -- " + c.note : "")).join("\n")).join("\n\n");
}

let sql: Promise<SqlJsStatic> | null = null;
let built: { version: number; db: Database } | null = null;

function fill(db: Database) {
  db.run(SCHEMA.map((t) => "CREATE TABLE " + t.name + " (" + t.columns.map((c) => c.name + " " + c.type).join(", ") + ");").join("\n"));
  const ins = (table: string, rows: unknown[][]) => {
    const t = SCHEMA.find((x) => x.name === table) as Table;
    const st = db.prepare("INSERT INTO " + table + " VALUES (" + t.columns.map(() => "?").join(",") + ")");
    for (const r of rows) st.run(r as (string | number | null)[]);
    st.free();
  };
  db.run("BEGIN");
  ins("lancamentos", K.TX.map((t) => {
    const spend = t.flow === "gasto";
    const mg = spend ? K.spendMega(t) : t.m, ct = spend ? K.spendCat(t) : t.c;
    return [t.id, t.d, t.d.slice(0, 7), t.cm, ACC_KEY[t.at], t.at === "CREDIT" ? -t.a : t.a, t.ds, t.flowP, t.flowP === "sweep" ? "vai-e-vem automático do CDB" : FLOWS[t.flowP] ? FLOWS[t.flowP].label : t.flowP,
      Math.round(K.spendOf(t) * 100) / 100, mg, K.megaLabel(mg), ct, K.catLabel(mg, ct), t.dark ? 1 : 0, t.src, t.rule, t.sw ? 1 : 0, t.intl ? 1 : 0, t.fx ? t.fx[1] : null, t.fx ? t.fx[0] : null];
  }));
  ins("meses", K.months().map((m) => {
    const a = K.agg(m), b = K.balance(m), c = K.monthCov(m);
    const cash = [a.entrouP + a.rendP, (a.flows.salario || 0) + a.salaryOwn, a.rendP, a.gastou, a.faturaPaga, a.investLiq, a.investido, a.voltou + a.ambIn, a.emprestLiq, a.guardou, a.rate, a.saldoVar];
    return [m, ...(b ? cash : cash.map(() => null)),
      b ? b.open : null, b ? b.close : null, a.spend, a.card, a.bank, a.vale, a.valeIn, a.dark, b ? 1 : 0, c && c.complete ? 1 : 0, K.confidence(m).level];
  }));
  ins("gastos", K.months().flatMap((m) => Object.entries(K.agg(m).byCat).map(([k, v]) => { const [g, c] = k.split("|"); return [m, g, K.megaLabel(g), c, K.catLabel(g, c), Math.round(v * 100) / 100]; })));
  ins("documentos", K.docStatus().map(({ d, r }) => [d.id, d.t, d.y, d.mo, d.fn, r.ok ? 1 : 0]));
  const stats = K.ruleStats();
  ins("regras", K.S.rules.map((r) => [r.id, r.priority, r.pattern_type, r.pattern, r.account_type, r.sign, r.mega, r.category, r.enabled ? 1 : 0, stats.matches.get(r.id) || 0]));
  db.run("COMMIT");
  // WITH … DELETE passes a "starts with WITH" check; SQLite itself refuses every write from here on.
  db.run("PRAGMA query_only = 1");
}

/** The database for the kernel's current data, rebuilt when the data changes. */
export async function database(): Promise<Database> {
  if (!sql) sql = initSqlJs({ locateFile: () => wasmUrl });
  const S = await sql;
  if (built && built.version === K.version) return built.db;
  if (built) built.db.close();
  const db = new S.Database();
  fill(db);
  built = { version: K.version, db };
  return db;
}

export interface QueryResult { columns: string[]; rows: (string | number | null)[][]; ms: number; truncated: boolean }

const ROW_CAP = 5000;
/** Runs one read-only statement. Anything but SELECT/WITH/EXPLAIN is refused. */
export async function query(text: string): Promise<QueryResult> {
  const s = text.trim().replace(/;+\s*$/, "");
  if (!s) throw new Error("escreva uma consulta");
  if (!/^(select|with|explain)\b/i.test(s)) throw new Error("só consultas de leitura: comece com SELECT ou WITH");
  if (/;\s*\S/.test(s.replace(/'(?:[^']|'')*'/g, "''"))) throw new Error("uma consulta por vez");
  const db = await database();
  const t0 = performance.now();
  const st = db.prepare(s);
  try {
    const columns = st.getColumnNames();
    const rows: (string | number | null)[][] = [];
    let truncated = false;
    while (st.step()) {
      if (rows.length >= ROW_CAP) { truncated = true; break; }
      rows.push(st.get() as (string | number | null)[]);
    }
    return { columns, rows, ms: performance.now() - t0, truncated };
  } finally {
    st.free();
  }
}

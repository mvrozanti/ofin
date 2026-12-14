// How a transaction reads in a list and in the drawer: ported from the old parts.js
// (txLabel, countsAs, ruleText, conflictText, megaOptions) without changing a word.
import { K } from "../store.ts";
import { ACC_LABEL, FLOWS } from "../kernel/kernel.ts";
import type { Rule, Tx } from "../kernel/types.ts";

const isRefundRow = (t: Tx) => t.flow === "gasto" && (t.at === "CREDIT" ? t.a < 0 : t.a > 0);
const loanWho = (t: Tx) => (t.m === "emprestimo" && K.catName(t.c) ? K.catLabel(t.m, t.c) : null);
const FLOWTONE: Record<string, string> = { entrou: "pos", voltou: "pos", investido: "inv", emprestimo: "inv", interno: "dim" };

export function txLabel(t: Tx): { text: string; tone?: string; chip?: string; title?: string } {
  if (isRefundRow(t)) return { text: t.refundTax ? "IOF devolvido" : t.refundOf ? "devolução de " + K.catLabel(t.refundOf.m, t.refundOf.c) + " de " + K.dShort(t.refundOf.d) : "devolução", tone: "pos" };
  if (t.flow === "gasto") return t.dark ? { text: "sem categoria", chip: "warn", title: K.catLabel(t.m, t.c) } : { text: K.catLabel(t.m, t.c) };
  if (t.flowP === "emprestou") { const who = loanWho(t); return { text: who ? "emprestado ao " + who : "emprestado (a receber)", tone: "inv" }; }
  if (t.flowP === "devolveram") { const who = loanWho(t); return { text: who ? who + " te devolveu" : "te devolveram", tone: "inv" }; }
  if (t.flowP === "renda_outra" && K.catName(t.c)) return { text: t.m === "pessoas" ? "recebido de " + K.catLabel(t.m, t.c) : K.catLabel(t.m, t.c), tone: "pos" };
  if (t.flowP === "interno" && K.catName(t.c)) return { text: K.catLabel(t.m, t.c), tone: "dim" };
  const f = FLOWS[t.flowP];
  if (f) return { text: f.label, tone: FLOWTONE[f.group] || "" };
  return { text: K.catLabel(t.m, t.c), tone: t.sw ? "dim" : "" };
}

export function countsAs(t: Tx): string {
  if (t.sw) return "vai-e-vem automático do CDB (não conta)";
  const v = K.money(Math.abs(t.a));
  if (isRefundRow(t)) return t.refundTax ? "devolução: abate " + v + " de IOF" : t.refundOf ? "devolução: abate " + v + " de " + K.catLabel(t.refundOf.m, t.refundOf.c) + " de " + K.dShort(t.refundOf.d) : "devolução: abate " + v + " de " + K.megaLabel(K.spendMega(t));
  if (t.flow === "gasto") return t.dark ? "gasto sem categoria" : "gasto em " + K.megaLabel(t.m);
  if (t.flowP === "estornado") { const o = t.reversalOf || t.reversedBy; return o ? "estornado: anula o lançamento de " + K.dShort(o.d) + " (" + K.money(o.a) + "), não conta" : "estornado, não conta"; }
  if (t.flowP === "interno") return t.k === "payment" || /^pagamento_/.test(t.c || "") ? "pagamento da fatura" : t.c === "devolucao_saldo_credor" ? "devolução de saldo credor do cartão" : "entre suas contas";
  if (t.flowP === "emprestou" || t.flowP === "devolveram") return txLabel(t).text;
  return FLOWS[t.flowP] ? FLOWS[t.flowP].label : K.catLabel(t.m, t.c);
}

export const PT_TYPE: Record<string, string> = { contains: "contém", startswith: "começa com", exact: "é igual a", regex: "segue o padrão" };
export const ruleText = (r: Rule) => "descrição " + (PT_TYPE[r.pattern_type] || "contém") + ' "' + r.pattern + '"' + (r.account_type ? " · só " + (ACC_LABEL[r.account_type] || r.account_type) : "") + (r.sign ? " · só " + (r.sign === "debit" ? "saída" : "entrada") : "");
export function conflictText(cs: { rule: Rule | undefined; n: number }[]) {
  const list = cs.filter((c) => c.rule) as { rule: Rule; n: number }[];
  if (!list.length) return "";
  const n = list.reduce((x, c) => x + c.n, 0);
  const minP = Math.min(...list.map((c) => c.rule.priority));
  const who = list.length === 1 ? "a regra #" + list[0].rule.id + " já decide " : "as regras " + list.map((c) => "#" + c.rule.id + " (" + K.int(c.n) + ")").join(", ") + " já decidem ";
  return who + K.int(n) + " desses; " + (minP > 0 ? "use um número de ordem menor que " + minP : "desligue ou edite " + (list.length === 1 ? "essa regra" : "essas regras"));
}
const BASE_MEGAS = ["alimentacao", "compra_loja", "compra_online", "moradia", "utilidades", "transporte", "saude", "assinatura", "pessoas", "emprestimo", "doacao", "saque", "taxas", "renda", "pix_out", "transferencia", "outros", "internal"];
export const megaOptions = () => BASE_MEGAS.concat([...new Set(K.TX.map((t) => t.m).filter((m) => m && !BASE_MEGAS.includes(m)))].sort());
export const srcInfo = (t: Tx) => t.src === "manual" ? { text: "à mão", cls: "is-warn", title: "categoria escolhida à mão" } : t.src === "regra" ? { text: "regra", cls: "", title: "regra #" + t.rule } : { text: "auto", cls: "", title: "sem regra: classificada automaticamente" };
/** The amount as the account sees it: a card purchase is money leaving, so it shows negative. */
export const shown = (t: Tx) => (t.at === "CREDIT" ? -t.a : t.a);

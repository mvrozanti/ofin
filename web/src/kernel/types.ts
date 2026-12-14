export type AccType = "BANK" | "CREDIT" | "BENEFIT";
export type Fx = [number | null, string | null, number | null];
export type TxRow = [string, string, number, number, string | null, string | null, number | null, string, number, number, string | null, number, Fx | null, number | null, number | null];

export interface Rule {
  id: number;
  pattern_type: "contains" | "startswith" | "exact" | "regex" | string;
  pattern: string;
  account_type: AccType | null;
  sign: "credit" | "debit" | null;
  mega: string;
  category: string;
  is_internal: boolean;
  priority: number;
  enabled: boolean;
  fresh?: boolean;
}

export interface CompiledRule extends Rule {
  pat: string;
  re?: RegExp | null;
  bad?: boolean;
}

export interface Override { id: string; mega: string | null; category: string | null; is_internal: boolean | null; note: string | null }

export interface DocRaw { id: string; t: string; y: number | null; mo: number | null; fn: string; pv: string; s: Record<string, any> }
export interface Doc extends DocRaw { i: number }

export interface Snapshot { source: string; asset: string | null; value_brl: number; taken_at: string; note: string | null }

export interface Bundle {
  today: string;
  user: string | null;
  can_write: boolean;
  tx: TxRow[];
  docs: DocRaw[];
  rules: Rule[];
  overrides: Override[];
  loans: string[];
  closed: { m: string; caveat: boolean }[];
  plan: Record<string, number | null>;
  budgets: Record<string, number>;
  acc: { id: string; type: string; sub: string | null; name: string; bal: number | null }[];
  snaps: Snapshot[];
}

export interface Tx {
  ix: number;
  id: string;
  d: string;
  at: AccType;
  a: number;
  m0: string;
  c0: string;
  r0: number | null;
  ds: string;
  sw: boolean;
  ji: boolean;
  k: string | null;
  intl: boolean;
  fx: Fx | null;
  doc: number | null;
  b: number | null;
  dn: string;
  m: string;
  c: string;
  rule: number | null;
  ruleWin: number | null;
  src: "manual" | "regra" | "auto";
  internal: boolean;
  flow: string;
  flowSpend: boolean;
  flowP: string;
  cm: string;
  refundOf: Tx | null;
  refundTax: boolean;
  refundExact: boolean;
  refundGeneric?: boolean;
  reversalOf?: Tx;
  reversedBy?: Tx;
  dark: boolean;
}

export interface Plan { cdb: number | null; btc: number | null; floor: number | null; rent: number | null; fireMonthly: number | null; budgets: Record<string, number> }

export interface Filter {
  preset?: string;
  from?: string | null;
  to?: string | null;
  q?: string;
  acc?: string[];
  megas?: string[];
  cats?: string[];
  flows?: string[];
  internal?: boolean;
  sweep?: boolean;
  dark?: boolean;
  rule?: number | null;
  src?: string;
  comp?: boolean;
  sort?: string;
}

export interface Agg {
  m: string;
  inc: number; spend: number; card: number; bank: number; vale: number; valeIn: number; dark: number; darkN: number;
  cdbInt: number; salary: number; flows: Record<string, number>; bankFlows: Record<string, number>;
  byMega: Record<string, number>; byCat: Record<string, number>; n: number; uncategorizedTx: Tx[];
  net: number; salaryOwn: number; entrouP: number; rendP: number; ambIn: number; voltou: number; investido: number;
  cripto: number; corretora: number; contaSuaSaida: number; faturaPaga: number; gastoConta: number; gastou: number;
  investLiq: number; outrosInt: number; guardou: number; emprestou: number; devolveram: number; emprestLiq: number;
  saldoVar: number; sobrouP: number; aporteLiq: number; noIncome: boolean; rate: number | null;
}

export interface CovMonth { month: string; miss: { k: string; m: string }[]; complete: boolean; card: "na" | "ok" | "sem" | "parcial" }
export interface Coverage { months: CovMonth[]; incomplete: CovMonth[]; ex: Map<string, Doc>; fa: Map<string, Doc>; first?: string; last?: string }
export interface Pending { k: string; label: string; why: string; where: string; later?: boolean }
export interface ReconRow { label: string; expected: number | null; computed: number; ok: boolean | null; diff: number; hint: string; unit: string }
export interface Recon { rows: ReconRow[]; ok: boolean; bad: ReconRow[]; txs: Tx[] }
export interface Issue { sev: "err" | "warn" | "info"; k: string; t: string }
export interface Balance { open: number | null; close: number | null; openDate: string; closeDate: string; cdb: { d: string; v: number }[] }
export interface WfStep { k: string; label: string; v: number }
export interface Waterfall { b: Balance | null; steps: WfStep[]; sum: number; residual: number | null }
export type RangeAgg = Record<string, number> & { months: string[]; incomplete: CovMonth[]; rate: number | null };
export interface Event { d: string; k: string; v: number; t: Tx }
export interface WriteResult { ok: boolean; why?: string; changed?: number; [k: string]: any }

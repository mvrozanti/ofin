(function () {
  "use strict";
  const K = (window.K = {});

  const MEGA_PT = {
    renda: "renda", moradia: "moradia", alimentacao: "alimentação", transporte: "transporte", saude: "saúde",
    assinatura: "assinaturas", compra_loja: "compras (loja)", compra_online: "compras (online)", utilidades: "contas da casa",
    pessoas: "pessoas", doacao: "doações", transferencia: "TED sem categoria", pix_out: "PIX sem categoria",
    saque: "saque", taxas: "taxas", financeiro: "financeiro", internal: "entre suas contas", emprestimo: "empréstimos", outros: "outros",
  };
  const CAT_PT = {
    salario: "salário", rendimento_cdb: "rendimento CDB", credito_cartao: "crédito cartão", devolucao_pix: "devolução pix",
    devolucao: "devolução", ressarcimento: "ressarcimento", pix_recebido: "pix recebido", sispag: "pagamento de empresa (SISPAG)",
    alimentacao: "alimentação", saude: "saúde", farmacia: "farmácia", condominio: "condomínio",
    transferencia_propria: "entre suas contas", gateway_qr: "pagamento por QR", eletronicos: "eletrônicos",
    restaurante: "restaurante", delivery_ifood: "delivery (iFood)", delivery: "delivery", fundo_investimento: "fundo de investimento",
    pagamento_cartao: "pagamento da fatura", pagamento_fatura: "pagamento da fatura", iof: "IOF", mercado: "mercado",
    padaria: "padaria", gasolina: "gasolina", uber: "Uber", "99taxi": "99", metro: "metrô", estacionamento: "estacionamento",
    ia: "IA", youtube: "YouTube", namecheap: "domínios", app_social: "app social", duolingo: "Duolingo", spotify: "Spotify",
    netflix: "Netflix", ifood_club: "iFood Club", github: "GitHub", cloudflare: "Cloudflare", vercel: "Vercel",
    digitalocean: "DigitalOcean", gofundme: "GoFundMe", vakinha: "Vakinha", gas: "gás", luz: "luz", agua: "água",
    telefone: "telefone", internet: "internet", boleto_app: "boleto", boleto: "boleto", aluguel: "aluguel",
    cigarro: "tabacaria/banca", barbearia: "barbearia", shopping: "shopping", amazon: "Amazon", mercado_livre: "Mercado Livre",
    shopee: "Shopee", shein: "Shein", alipay: "AliExpress/Alipay", aliexpress: "AliExpress", magalu: "Magalu",
    marketp: "marketplace", dlocal: "dLocal", equipamento: "equipamento", pix_pessoa: "pix pra pessoa",
    pix_pagamento: "pix pra empresa", ted: "TED", doc: "DOC", saque: "saque", compra_online: "compra online",
    debito_automatico: "débito automático", latam: "cripto (LATAM)", aibr: "cripto (AIBR)",
    gowd: "Binance (GOWD)", pagali: "cripto (PAGALI)", bifinity: "Binance (Bifinity)", novadax: "cripto (NovaDAX)", roupas: "roupas", governo: "governo (taxas e multas)", investimento: "corretora",
    sweep_resgate: "CDB → conta (automático)", sweep_aplicacao: "conta → CDB (automático)", saldo_cdb: "saldo CDB",
    estorno: "estorno", devolucao_saldo_credor: "devolução de saldo credor", outros: "outros",
    resgate_investimento: "voltou da corretora", restituicao_ir: "restituição do IR", correios: "Correios", jogos: "jogos", manutencao: "manutenção",
    tarifa: "tarifa do banco", familia: "família", doceria: "doceria", youtube_super: "YouTube (Super Chat)", givesendgo: "vaquinha (GiveSendGo)",
    compra_debito: "compra no débito", internacional_outros: "compra internacional", google: "Google", tinder: "Tinder",
    vale_refeicao: "vale-refeição",
  };
  K.megaLabel = (m) => MEGA_PT[m || "outros"] || (m || "outros").replace(/_/g, " ");
  K.catLabel = (m, c) => {
    if (!c || c === "outros" || c === "uncategorized") return K.megaLabel(m);
    if (/^pessoa_[a-z]{2}$/i.test(c)) return c.replace("_", " ").replace(/ ([a-z]{2})$/i, (x, y) => " " + y.toUpperCase());
    return CAT_PT[c] || c.replace(/_/g, " ");
  };
  K.catName = (c) => (!c || c === "outros" || c === "uncategorized" ? "" : CAT_PT[c] || c.replace(/_/g, " "));
  K.catFromLabel = (s, prefer) => {
    const v = (s || "").trim();
    if (!v) return "";
    const n = v.toLowerCase();
    if (prefer && K.catName(prefer).toLowerCase() === n) return prefer;
    const hit = Object.keys(CAT_PT).find((k) => CAT_PT[k].toLowerCase() === n);
    return hit || v;
  };
  K.pl = (n, one, many) => K.int(n) + " " + (n === 1 ? one : many || one + "s");
  const FX_SYM = { USD: "US$", EUR: "€", GBP: "£", BRL: "R$" };
  K.fxText = (fx, withRate) => {
    if (!fx || !fx[1] || fx[1] === "BRL" || fx[0] == null) return "";
    const nfx = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const nfr = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const sym = FX_SYM[fx[1]] || fx[1];
    const orig = K.S && K.S.hide ? sym + " •••" : sym + " " + nfx.format(fx[0]);
    return withRate && fx[2] ? orig + " a R$ " + nfr.format(fx[2]) : orig;
  };

  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const MES_LONGO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  K.mLabel = (m) => { const [y, mo] = m.split("-"); return MES[+mo - 1] + "/" + y; };
  K.mLong = (m) => { const [y, mo] = m.split("-"); return MES_LONGO[+mo - 1] + " de " + y; };
  K.dLabel = (d) => { if (!d) return "—"; const [y, mo, da] = String(d).split("-"); return da + "/" + mo + "/" + y; };
  K.dShort = (d) => { if (!d) return "—"; const [, mo, da] = String(d).split("-"); return da + "/" + mo; };
  K.nextM = (m) => { let [y, mo] = m.split("-").map(Number); mo++; if (mo === 13) { mo = 1; y++; } return y + "-" + String(mo).padStart(2, "0"); };
  K.prevM = (m) => { let [y, mo] = m.split("-").map(Number); mo--; if (mo === 0) { mo = 12; y--; } return y + "-" + String(mo).padStart(2, "0"); };
  K.monthEnd = (m) => { const [y, mo] = m.split("-").map(Number); return m + "-" + String(new Date(y, mo, 0).getDate()).padStart(2, "0"); };

  const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  K.money = (v, opt) => {
    if (K.S && K.S.hide && !(opt && opt.force)) return "R$ •••";
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const s = (v < 0 ? "−" : "") + "R$ " + nf2.format(Math.abs(v));
    return opt && opt.sign && v > 0 ? "+" + s : s;
  };
  K.moneyK = (v, opt) => {
    if (K.S && K.S.hide && !(opt && opt.force)) return "•••";
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const a = Math.abs(v);
    const s = a >= 1000 ? nf1.format(a / 1000) + "k" : nf0.format(a);
    return (v < 0 ? "−" : opt && opt.sign && v > 0 ? "+" : "") + "R$ " + s;
  };
  K.pct = (v) => (v === null || v === undefined || !isFinite(v) ? "—" : nf1.format(v * 100) + "%");
  K.int = (v) => nf0.format(v);

  const strip = (s) => (s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  K.norm = (s) => strip(s).toLowerCase();

  K.DARK = ["pix_out", "transferencia", "outros"];
  const CRYPTO = ["latam", "aibr", "gowd", "pagali", "bifinity", "novadax"];
  const BROKER = ["investimento", "fundo_investimento", "resgate_investimento"];
  const CRYPTO_RE = /gowd|novadax|aibr|bifinity|latam|pagali|binance/i;
  K.CRYPTO = CRYPTO;

  const RAW = {};
  K.RAW = RAW;

  K.S = {
    lock: false, hide: false, month: null, today: new Date().toISOString().slice(0, 10), user: null,
    overrides: new Map(), loans: new Map(), notes: new Map(), closed: new Set(), caveat: new Set(), views: [],
    plan: { cdb: null, btc: null, floor: null, rent: null, fireMonthly: null, budgets: {} },
    rules: [], log: [], snaps: [],
  };
  try { K.S.hide = localStorage.getItem("ofin:hide") === "1"; } catch (e) {}
  const subs = new Set();
  K.on = (f) => { subs.add(f); return () => subs.delete(f); };
  K.emit = (why) => { cache.clear(); subs.forEach((f) => { try { f(why); } catch (e) { console.error(e); } }); };
  const cache = new Map();
  const memo = (key, fn) => { if (cache.has(key)) return cache.get(key); const v = fn(); cache.set(key, v); return v; };

  function txSign(at, a) { return at === "CREDIT" ? (a < 0 ? "credit" : "debit") : (a > 0 ? "credit" : "debit"); }
  K.txSign = txSign;
  K.AT = ["BANK", "CREDIT", "BENEFIT"];
  K.ACC_KEY = { BANK: "conta", CREDIT: "cartao", BENEFIT: "vale" };
  K.ACC_LABEL = { BANK: "conta", CREDIT: "cartão", BENEFIT: "vale" };

  function compile(r) {
    const c = { ...r, pat: r.pattern_type === "regex" ? r.pattern || "" : (r.pattern || "").toLowerCase() };
    if (r.pattern_type === "regex") { try { c.re = new RegExp(c.pat, "i"); } catch (e) { c.re = null; c.bad = true; } }
    return c;
  }
  K.compile = compile;
  function matches(r, dn) {
    if (r.pattern_type === "exact") return dn === r.pat;
    if (r.pattern_type === "startswith") return dn.startsWith(r.pat);
    if (r.pattern_type === "regex") return !!(r.re && r.re.test(dn));
    return r.pat !== "" && dn.indexOf(r.pat) !== -1;
  }
  K.ruleMatches = (r, t) => {
    const c = r.pat !== undefined ? r : compile(r);
    if (c.account_type && c.account_type !== t.at) return false;
    if (c.sign && c.sign !== txSign(t.at, t.a)) return false;
    return matches(c, t.dn);
  };

  let compiled = [];
  function recompile() {
    compiled = K.S.rules.filter((r) => r.enabled).map(compile).sort((a, b) => a.priority - b.priority || a.id - b.id);
  }
  function winner(t) {
    const sg = txSign(t.at, t.a);
    for (const r of compiled) {
      if (r.account_type && r.account_type !== t.at) continue;
      if (r.sign && r.sign !== sg) continue;
      if (matches(r, t.dn)) return r;
    }
    return null;
  }

  function classifyAll() {
    recompile();
    for (const t of K.TX) {
      const w = winner(t);
      t.ruleWin = w ? w.id : null;
      t.m = t.m0; t.c = t.c0; t.rule = t.r0;
      t.src = K.S.overrides.has(t.id) ? "manual" : t.r0 != null ? "regra" : "auto";
      t.internal = t.m === "internal";
      t.flow = flowOf(t);
      t.flowSpend = t.flow === "gasto";
      t.flowP = flowProposed(t);
      t.cm = K.compMonth(t);
      t.refundOf = null; t.refundTax = false; t.refundExact = false;
    }
    pairReversals();
    pairCardPayments();
    markOwnSalary();
    matchRefunds();
    for (const t of K.TX) {
      const debit = t.at === "CREDIT" ? t.a > 0 : t.a < 0;
      t.dark = t.flowSpend && debit && !t.refundOf && !t.refundTax && (K.DARK.includes(t.m) || !t.m);
    }
  }

  const ONE_DAY = 864e5;
  const daysApart = (a, b) => Math.abs(Date.parse(a.d) - Date.parse(b.d)) / ONE_DAY;
  function neutralize(t) { t.flow = "interno"; t.flowSpend = false; t.flowP = "estornado"; }
  function pairReversals() {
    const bank = K.TX.filter((t) => t.at === "BANK" && !t.sw);
    const used = new Set();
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
    const cardPays = K.TX.filter((t) => t.at === "CREDIT" && t.k === "payment");
    for (const t of K.TX) {
      if (t.at !== "BANK" || t.sw) continue;
      if (t.a > 0 && (t.c === "credito_cartao" || t.c === "devolucao_saldo_credor")) { t.flow = "interno"; t.flowSpend = false; t.flowP = "fatura_paga"; continue; }
      if (t.a < 0 && t.flow === "interno" && t.flowP !== "fatura_paga" && cardPays.some((x) => x.d === t.d && Math.abs(Math.abs(x.a) + t.a) < 0.005)) t.flowP = "fatura_paga";
    }
  }

  function matchRefunds() {
    const debits = K.TX.filter((t) => t.at !== "CREDIT" && t.flow === "gasto" && t.a < 0);
    const purchases = K.TX.filter((t) => t.at === "CREDIT" && t.flow === "gasto" && t.a > 0);
    const left = new Map();
    const room = (x) => (left.has(x) ? left.get(x) : Math.abs(x.a));
    const take = (x, v) => left.set(x, room(x) - v);
    for (const t of K.TX) {
      if (t.at !== "CREDIT" || t.flow !== "gasto" || t.a >= 0) continue;
      const day = Date.parse(t.d), cents = Math.round(-t.a * 100);
      const within = (x, days) => { const dx = Date.parse(x.d); return dx <= day && day - dx <= days * 864e5; };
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
    for (const t of K.TX) {
      if (t.at === "CREDIT") continue;
      if (!(t.flow === "gasto" && t.a > 0)) continue;
      const day = Date.parse(t.d), cents = Math.round(t.a * 100);
      const within = (x, days) => { const dx = Date.parse(x.d); return dx <= day && day - dx <= days * 864e5; };
      const hit = debits.filter((x) => x.at === t.at && within(x, 40) && Math.round(-x.a * 100) === cents && room(x) >= t.a - 0.005).pop();
      t.refundExact = !!hit;
      t.refundOf = hit || null;
      if (hit) { take(hit, t.a); t.cm = hit.cm; }
    }
  }
  const REFUND_GROUP = new Set(["renda", "internal"]);
  K.spendMega = (t) => (t.refundTax ? "taxas" : t.refundOf ? t.refundOf.m : REFUND_GROUP.has(t.m) ? "outros" : t.m) || "outros";
  K.spendCat = (t) => (t.refundTax ? "iof" : t.refundOf ? t.refundOf.c : REFUND_GROUP.has(t.m) ? "devolucao" : t.c) || "outros";

  function markOwnSalary() {
    const salMonths = new Set(K.TX.filter((t) => t.flowP === "salario" && t.a > 0).map((t) => t.d.slice(0, 7)));
    for (const t of K.TX) {
      if (t.flowP !== "conta_sua_entrada" || t.src === "manual") continue;
      const m = t.d.slice(0, 7);
      const day = +t.d.slice(8), last = +K.monthEnd(m).slice(8);
      const payMonth = day <= 2 ? K.prevM(m) : m;
      if (salMonths.has(payMonth)) continue;
      const payday = Math.abs(day - 15) <= 2 || day >= last - 3 || day <= 2;
      if (payday && t.a >= 1000 && t.a <= 7000) t.flowP = "salario_conta_sua";
    }
  }

  const REFUND_CATS = new Set(["devolucao_pix", "devolucao", "ressarcimento"]);
  function isRefund(t) {
    if (t.at !== "BANK" || t.a <= 0 || t.sw || t.m === "internal") return false;
    if (t.m === "renda") return REFUND_CATS.has(t.c) && !CRYPTO_RE.test(t.ds);
    return t.m !== "pessoas";
  }
  function flowOf(t) {
    if (t.at === "BENEFIT") {
      if (t.m === "internal") return "interno";
      if (t.a > 0 && t.k === "deposit") return "beneficio";
      return t.a !== 0 ? "gasto" : "zero";
    }
    if (t.at === "BANK") {
      if (t.sw) return "sweep";
      if (t.m === "emprestimo" || K.S.loans.has(t.id)) return "emprestimo";
      if (t.m === "internal") return "interno";
      if (isRefund(t)) return "gasto";
      return t.a > 0 ? "renda" : "gasto";
    }
    if (t.m === "internal") return "interno";
    return t.a !== 0 ? "gasto" : "zero";
  }
  function flowProposed(t) {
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

  K.FLOWS = {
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

  function docsFor() {
    const ex = new Map(), fa = new Map();
    for (const d of K.DOCS) {
      if (d.y == null || d.mo == null) continue;
      const k = d.y + "-" + String(d.mo).padStart(2, "0");
      if (d.t === "extrato") ex.set(k, d); else if (d.t === "fatura") fa.set(k, d);
    }
    return { ex, fa };
  }

  K.coverage = () => memo("cov", () => {
    const { ex, fa } = docsFor();
    if (!ex.size) return { months: [], incomplete: [], ex, fa };
    const all = [...ex.keys(), ...fa.keys()].sort();
    let m = all[0];
    const last = [...ex.keys()].sort().pop();
    const cardFrom = fa.size ? [...fa.keys()].sort()[0] : null;
    const out = [];
    while (m <= last) {
      const miss = [];
      if (!ex.has(m)) miss.push({ k: "extrato", m });
      const cardNA = !cardFrom || m < cardFrom;
      if (!cardNA && !fa.has(m)) miss.push({ k: "fatura_mes", m });
      if (!cardNA && !fa.has(K.nextM(m))) miss.push({ k: "fatura_seguinte", m: K.nextM(m) });
      out.push({ month: m, miss, complete: !miss.length, card: cardNA ? "na" : !miss.some((x) => x.k !== "extrato") ? "ok" : miss.filter((x) => x.k !== "extrato").length === 2 ? "sem" : "parcial" });
      m = K.nextM(m);
    }
    return { months: out, incomplete: out.filter((x) => !x.complete), ex, fa, first: all[0], last };
  });
  K.monthCov = (m) => K.coverage().months.find((x) => x.month === m) || null;
  K.covReason = (c) => {
    if (!c || c.complete) return "";
    const kinds = c.miss.map((x) => x.k);
    const parts = [];
    if (kinds.includes("extrato")) parts.push("falta o extrato");
    const card = kinds.filter((k) => k !== "extrato");
    const mm = c.month.slice(5);
    if (card.length === 2) parts.push("sem dados do cartão");
    else if (card[0] === "fatura_mes") parts.push("falta a fatura que fecha em " + K.mLabel(c.month) + ": compras no cartão até ~12/" + mm + " não aparecem");
    else if (card[0] === "fatura_seguinte") parts.push("falta a fatura que fecha em " + K.mLabel(K.nextM(c.month)) + ": compras no cartão a partir de ~13/" + mm + " não aparecem");
    return parts.join("; ");
  };
  K.pending = () => memo("pend", () => {
    const { ex, fa } = K.coverage();
    const out = [];
    if (ex.size) {
      let m = K.nextM([...ex.keys()].sort().pop());
      while (K.monthEnd(m) < K.S.today) { out.push({ k: "extrato", label: "extrato de " + K.mLong(m), why: "o mês já fechou", where: "site do Itaú → box documentos → Extrato mensal consolidado" }); m = K.nextM(m); }
      if (m <= K.S.today.slice(0, 7)) out.push({ k: "extrato_futuro", label: "extrato de " + K.mLong(m), why: "sai depois de " + K.dLabel(K.monthEnd(m)), where: "site do Itaú", later: true });
    }
    if (fa.size) {
      const latest = [...fa.keys()].sort().pop();
      let close = (fa.get(latest).s || {}).next_close_estimated;
      let guard = 0;
      while (close && close <= K.S.today && guard++ < 24) {
        out.push({ k: "fatura", label: "fatura que fecha em " + K.dLabel(close), why: "já fechou", where: "app do Itaú → Cartões → Acessar faturas" });
        const [y, mo, da] = close.split("-").map(Number);
        const nm = K.nextM(y + "-" + String(mo).padStart(2, "0"));
        close = nm + "-" + String(Math.min(da, +K.monthEnd(nm).slice(8))).padStart(2, "0");
      }
      if (close) out.push({ k: "fatura_futura", label: "fatura que fecha em " + K.dLabel(close), why: "ainda não fechou", where: "app do Itaú", later: true });
    }
    return out;
  });
  K.FOLDER = [];

  K.recon = (doc) => {
    const s = doc.s || {};
    const txs = K.TX.filter((t) => t.doc === doc.i);
    const rows = [];
    const r2 = (x) => Math.round(x * 100) / 100;
    const row = (label, expected, computed, hint, unit) => {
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
      row("soma dos lançamentos internacionais", s.international_subtotal == null ? null : +s.international_subtotal - intlCred, intl, "compras em dólar convertidas, sem o IOF" + (intlCred ? "; o subtotal impresso não inclui " + K.money(intlCred) + " de créditos internacionais" : ""));
      if (iof || iofLines) row("IOF lançado = IOF do resumo", iof, iofLines, "o 'repasse de IOF' vira uma linha de gasto na data do fechamento");
      row("soma dos pagamentos", s.payment_amount, pay, "o que você pagou da fatura anterior");
      if (s.current_charges != null) row("nacional + internacional + IOF = lançamentos atuais", s.current_charges, dom + intl + iof, "o total que o banco imprime");
    }
    const bad = rows.filter((r) => r.ok === false);
    return { rows, ok: !bad.length, bad, txs };
  };

  K.docStatus = () => memo("docstatus", () => K.DOCS.map((d) => ({ d, r: K.recon(d) })));

  K.loansOpen = (upTo) => {
    const per = {};
    for (const t of K.TX) {
      if (t.flow !== "emprestimo" || (upTo && t.d > upTo)) continue;
      const who = t.m === "emprestimo" ? t.c : "marcados como a receber";
      const p = per[who] || (per[who] = { who, open: 0, since: t.d });
      p.open -= t.a;
    }
    return Object.values(per).filter((p) => p.open > 0.005).sort((a, b) => b.open - a.open);
  };
  K.txOfMonth = (m) => memo("tom:" + m, () => K.TX.filter((t) => t.d.startsWith(m)));
  K.txOfComp = (m) => memo("toc:" + m, () => K.TX.filter((t) => t.cm === m));
  K.compMonth = (t) => (t.m === "moradia" && t.c === "aluguel" && +t.d.slice(8) >= 25 ? K.nextM(t.d.slice(0, 7)) : t.d.slice(0, 7));

  K.agg = (m) => memo("agg:" + m, () => {
    const txs = m === "*" ? K.TX : K.txOfMonth(m);
    const a = { m, inc: 0, spend: 0, card: 0, bank: 0, vale: 0, valeIn: 0, dark: 0, darkN: 0, cdbInt: 0, salary: 0, flows: {}, bankFlows: {}, byMega: {}, byCat: {}, n: txs.length, uncategorizedTx: [] };
    for (const t of txs) {
      if (t.flow === "beneficio") a.inc += t.a;
      if (t.flow === "renda") { a.inc += t.a; if (t.c === "rendimento_cdb") a.cdbInt += t.a; if (t.c === "salario") a.salary += t.a; }
      const fp = t.flowP;
      if (fp && K.FLOWS[fp]) a.flows[fp] = (a.flows[fp] || 0) + (t.at === "CREDIT" ? -t.a : t.a);
      if (t.at === "BANK" && fp && K.FLOWS[fp]) a.bankFlows[fp] = (a.bankFlows[fp] || 0) + t.a;
    }
    for (const t of m === "*" ? K.TX : K.txOfComp(m)) {
      if (t.flow === "gasto") {
        const v = t.at === "CREDIT" ? t.a : -t.a;
        a.spend += v; if (t.at === "CREDIT") a.card += v; else if (t.at === "BENEFIT") a.vale += v; else a.bank += v;
        const mg = K.spendMega(t);
        a.byMega[mg] = (a.byMega[mg] || 0) + v;
        const ck = mg + "|" + K.spendCat(t);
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

  K.months = () => memo("months", () => {
    if (!K.TX.length) return [];
    const first = K.TX[0].d.slice(0, 7), last = K.TX[K.TX.length - 1].d.slice(0, 7);
    const out = []; let m = first;
    while (m <= last) { out.push(m); m = K.nextM(m); }
    return out;
  });
  K.latestMonth = () => { const ms = K.months(); return ms.length ? ms[ms.length - 1] : null; };
  K.latestDate = () => (K.TX.length ? K.TX[K.TX.length - 1].d : null);

  K.balance = (m) => {
    const { ex } = K.coverage();
    const d = ex.get(m);
    if (!d) return null;
    const s = d.s || {};
    return { open: s.opening_balance != null ? +s.opening_balance : null, close: s.closing_balance != null ? +s.closing_balance : null, openDate: s.opening_date, closeDate: s.closing_date, cdb: (s.cdb_snapshots || []).map((x) => ({ d: x.date, v: +x.cdb_balance })) };
  };
  K.balanceSeries = () => memo("balser", () => {
    const out = [];
    for (const d of K.DOCS) if (d.t === "extrato") for (const x of (d.s.cdb_snapshots || [])) out.push({ d: x.date, v: +x.cdb_balance + (x.date < "2024-02-01" ? 10 : 1) });
    out.sort((a, b) => (a.d < b.d ? -1 : 1));
    return out;
  });

  K.waterfall = (m) => memo("wf:" + m, () => {
    const b = K.balance(m);
    const a = K.agg(m);
    const f = a.bankFlows;
    const bankGasto = -K.txOfMonth(m).filter((t) => t.at === "BANK" && t.flow === "gasto").reduce((s, t) => s + t.a, 0);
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

  K.filter = (txs, F) => {
    const q = F.q ? K.norm(F.q) : null;
    return txs.filter((t) => {
      const day = F.comp ? t.cm + "-15" : t.d;
      if (F.from && day < F.from) return false;
      if (F.to && day > F.to) return false;
      if (F.acc && F.acc.length && !F.acc.includes(K.ACC_KEY[t.at])) return false;
      const mg = F.comp ? K.spendMega(t) : t.m || "outros", ct = F.comp ? K.spendCat(t) : t.c || "outros";
      if (F.megas && F.megas.length && !F.megas.includes(mg)) return false;
      if (F.cats && F.cats.length && !F.cats.includes(mg + "|" + ct)) return false;
      if (F.comp && !t.flowSpend) return false;
      if (F.flows && F.flows.length && !F.flows.includes(t.flowP)) return false;
      if (!F.internal && t.flow === "interno" && !(F.flows && F.flows.length) && F.rule == null) return false;
      if (!F.sweep && t.sw && F.rule == null) return false;
      if (F.dark && !t.dark) return false;
      if (F.rule != null && t.rule !== F.rule) return false;
      if (F.src && t.src !== F.src) return false;
      if (q && t.dn.indexOf(q) === -1 && K.norm(K.catLabel(t.m, t.c)).indexOf(q) === -1) return false;
      return true;
    });
  };
  K.sortTx = (txs, by, dir) => {
    const s = txs.slice();
    const d = dir === "asc" ? 1 : -1;
    if (by === "valor") s.sort((a, b) => (Math.abs(a.a) - Math.abs(b.a)) * d || (a.d < b.d ? 1 : -1));
    else if (by === "desc") s.sort((a, b) => a.ds.localeCompare(b.ds) * d);
    else if (by === "cat") s.sort((a, b) => K.catLabel(a.m, a.c).localeCompare(K.catLabel(b.m, b.c)) * d);
    else s.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.ix - b.ix) * d);
    return s;
  };
  K.spendOf = (t) => (t.flow === "gasto" ? (t.at === "CREDIT" ? t.a : -t.a) : 0);

  K.PRESETS = [
    { k: "mes", label: "mês" }, { k: "3m", label: "3 meses" }, { k: "6m", label: "6 meses" }, { k: "12m", label: "12 meses" },
    { k: "ano", label: "este ano" }, { k: "tudo", label: "tudo" }, { k: "custom", label: "datas…" },
  ];
  K.presetRange = (k, anchorMonth) => {
    const am = anchorMonth || K.latestMonth();
    if (!am) return { from: null, to: null, label: "sem dados" };
    const back = (n) => { let m = am; for (let i = 1; i < n; i++) m = K.prevM(m); return m; };
    const to = K.monthEnd(am);
    const lab = (f) => K.mLabel(f) + (f === am ? "" : " → " + K.mLabel(am));
    if (k === "mes") return { from: am + "-01", to, label: K.mLong(am) };
    if (k === "3m") return { from: back(3) + "-01", to, label: lab(back(3)) };
    if (k === "6m") return { from: back(6) + "-01", to, label: lab(back(6)) };
    if (k === "12m") return { from: back(12) + "-01", to, label: lab(back(12)) };
    if (k === "ano") return { from: am.slice(0, 4) + "-01-01", to, label: "jan → " + K.mLabel(am) };
    return { from: null, to: null, label: "tudo (" + K.mLabel(K.months()[0]) + " → " + K.mLabel(am) + ")" };
  };

  K.rangeAgg = (from, to) => {
    const ms = K.months().filter((m) => (!from || K.monthEnd(m) >= from) && (!to || m + "-01" <= to));
    const keys = ["inc", "spend", "net", "dark", "darkN", "investido", "voltou", "entrouP", "rendP", "ambIn", "sobrouP", "card", "gastou", "guardou", "investLiq", "saldoVar", "faturaPaga", "gastoConta", "salaryOwn", "outrosInt", "emprestou", "devolveram", "emprestLiq", "vale", "valeIn"];
    const t = { months: ms, incomplete: [] };
    for (const k of keys) t[k] = 0;
    for (const m of ms) {
      const a = K.agg(m);
      for (const k of keys) t[k] += a[k];
      const c = K.monthCov(m); if (c && !c.complete) t.incomplete.push(c);
    }
    t.rate = t.inc > 0 ? t.net / t.inc : null;
    return t;
  };

  K.confidence = (m) => {
    const c = K.monthCov(m);
    const a = K.agg(m);
    const issues = [];
    if (!c) issues.push({ sev: "err", k: "sem_extrato", t: "sem extrato deste mês" });
    else if (c.miss.some((x) => x.k === "extrato")) issues.push({ sev: "err", k: "cobertura", t: "falta o extrato deste mês: os totais vão mudar" });
    else if (!c.complete) issues.push({ sev: "info", k: "cobertura", t: "os totais estão fechados (vêm do extrato); só as categorias do cartão estão incompletas: " + K.covReason(c) });
    if (a.salaryOwn > 0) issues.push({ sev: "info", k: "salario_provavel", t: K.moneyK(a.salaryOwn) + " de salário chegaram por PIX da sua conta em outro banco" });
    if (a.noIncome) issues.push({ sev: "warn", k: "sem_renda", t: "quase nada entrou no Itaú este mês (" + K.moneyK(a.entrouP + a.rendP) + "), então 'sobrou' e a taxa não dizem nada" + (a.ambIn > 1000 ? "; " + K.moneyK(a.ambIn) + " vieram da sua conta em outro banco" : "") });
    if (a.darkN) issues.push({ sev: a.dark > 1000 ? "warn" : "info", k: "sem_destino", t: K.pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " somando " + K.moneyK(a.dark) });
    if (a.investido > 0) issues.push({ sev: "info", k: "investido", t: K.moneyK(a.investido) + " foram pra investimentos (cripto, corretora ou sua conta em outro banco)" });
    const wf = K.waterfall(m);
    if (wf.residual !== null && Math.abs(wf.residual) >= 0.01) issues.push({ sev: "err", k: "nao_bate", t: "o saldo não fecha: sobra " + K.money(wf.residual) + " sem explicação" });
    const ex = K.coverage().ex.get(m);
    if (ex) { const r = K.recon(ex); if (!r.ok) issues.push({ sev: "err", k: "recon", t: "o extrato não confere com o PDF (" + K.pl(r.bad.length, "soma não bate", "somas não batem") + ")" }); }
    const level = issues.some((x) => x.sev === "err") ? "baixa" : issues.some((x) => x.sev === "warn") ? "média" : "alta";
    return { level, issues, cov: c };
  };

  K.api = async (method, path, body) => {
    const res = await fetch(path, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) return { ok: false, why: (data && (data.detail || data.error)) || "o servidor recusou (" + res.status + ")" };
    return Object.assign({ ok: true }, data || {});
  };
  K.snapshot = () => new Map(K.TX.map((t) => [t.id, t.m + "|" + t.c]));
  K.changedSince = (snap) => K.TX.filter((t) => snap.get(t.id) !== t.m + "|" + t.c).length;
  K.write = async (method, path, body, label) => {
    if (K.S.lock) return { ok: false, why: "somente leitura: entre pra editar" };
    const snap = K.snapshot();
    let r;
    try { r = await K.api(method, path, body); } catch (e) { return { ok: false, why: "sem conexão com o servidor; tente de novo" }; }
    if (!r.ok) return r;
    try { await K.reload(); } catch (e) { return { ok: false, why: "gravei, mas não consegui recarregar a página: atualize" }; }
    r.changed = K.changedSince(snap);
    if (label) K.S.log.unshift({ when: Date.now(), t: label + (r.changed ? " · " + K.pl(r.changed, "lançamento mudou", "lançamentos mudaram") : "") });
    return r;
  };
  K.categorize = async (ids, body) => {
    if (body.mode === "rule") {
      if (ids.length) return K.write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", body, "regra criada");
      const r = await K.write("POST", "/api/rules", body, "regra criada");
      if (r.ok) r.affected = r.changed;
      return r;
    }
    if (body.mode === "clear") return K.write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", { mode: "clear" }, "manual desfeito");
    if (ids.length === 1) { const r = await K.write("POST", "/api/transactions/" + encodeURIComponent(ids[0]) + "/categorize", Object.assign({}, body, { mode: "once" }), "categorizado à mão"); if (r.ok) r.affected = 1; return r; }
    const r = await K.write("POST", "/api/transactions/bulk_categorize", { ids, mega: body.mega, category: body.category, is_internal: body.is_internal || null }, "categorizados à mão: " + ids.length);
    if (r.ok) r.affected = ids.length;
    return r;
  };
  K.previewRule = (r) => {
    if (!r.pattern) return { n: 0, txs: [], changes: 0, conflicts: [] };
    const c = compile({ ...r, pattern: (r.pattern || "").toLowerCase() });
    const hits = K.TX.filter((t) => K.ruleMatches(c, t));
    const prio = r.priority || 50;
    let changes = 0; const conflicts = new Map();
    for (const t of hits) {
      if (K.S.overrides.has(t.id)) continue;
      const w = t.ruleWin != null ? K.S.rules.find((x) => x.id === t.ruleWin) : null;
      if (w && (w.priority < prio || (w.priority === prio && w.id < 1e9))) { conflicts.set(w.id, (conflicts.get(w.id) || 0) + 1); continue; }
      if ((r.is_internal ? "internal" : r.mega) !== t.m || r.category !== t.c) changes++;
    }
    return { n: hits.length, txs: hits, changes, conflicts: [...conflicts.entries()].map(([id, n]) => ({ rule: K.S.rules.find((x) => x.id === id), n })) };
  };
  K.ruleOp = async (op, id, patch) => {
    const r = K.S.rules.find((x) => x.id === id);
    if (!r) return { ok: false, why: "regra não encontrada" };
    let res;
    if (op === "toggle") res = await K.write("PATCH", "/api/rules/" + id, { enabled: !r.enabled }, "regra #" + id + (r.enabled ? " desligada" : " ligada"));
    else if (op === "delete") res = await K.write("DELETE", "/api/rules/" + id, null, "regra #" + id + " apagada");
    else res = await K.write("PATCH", "/api/rules/" + id, patch, "regra #" + id + " editada");
    if (res.ok) res.changed = res.changed || 0;
    return res;
  };
  K.recategorizeAll = async () => { const r = await K.write("POST", "/api/recategorize", null, "recategorizado"); if (r.ok) { r.n = r.updated; r.skipped = r.skipped_overrides; } return r; };
  K.closeMonth = (m, closed, caveat) => K.write("PUT", "/api/months/" + m + "/close", { closed, caveat: !!caveat }, K.mLabel(m) + (closed ? " fechado" : " reaberto"));
  K.savePlan = (plan) => K.write("PUT", "/api/plan", plan, "metas salvas");
  K.saveBudget = (mega, amount) => K.write("PUT", "/api/budgets/" + encodeURIComponent(mega), { amount: amount || null }, "limite de " + K.megaLabel(mega) + " salvo");
  K.ruleStats = () => memo("rulestats", () => {
    const n = new Map();
    for (const t of K.TX) if (t.rule != null) n.set(t.rule, (n.get(t.rule) || 0) + 1);
    const dup = new Map();
    for (const r of K.S.rules) { const k = [r.pattern_type, r.pattern, r.account_type, r.sign].join("|"); dup.set(k, (dup.get(k) || []).concat(r.id)); }
    const shadowed = new Map();
    for (const r of K.S.rules) {
      if (!r.enabled) continue;
      const c = compile(r);
      const hits = K.TX.filter((t) => K.ruleMatches(c, t));
      if (hits.length && !n.get(r.id)) shadowed.set(r.id, hits.length);
    }
    return { matches: n, dups: [...dup.values()].filter((x) => x.length > 1), shadowed };
  });

  K.csv = (txs) => {
    const esc = (s) => { const v = String(s == null ? "" : s); return '"' + (/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"'; };
    const lines = ["data,conta,valor,fluxo,grupo,categoria,origem,descricao"];
    const flowName = (t) => (t.flowP === "sweep" ? "vai-e-vem automático do CDB" : t.flowP === "gasto" ? "gasto" : K.FLOWS[t.flowP] ? K.FLOWS[t.flowP].label : t.flowP);
    const srcName = { manual: "à mão", regra: "regra", auto: "automática" };
    for (const t of txs) lines.push([esc(t.d), esc(K.ACC_LABEL[t.at]), t.a.toFixed(2), esc(flowName(t)), esc(K.megaLabel(t.m)), esc(K.catLabel(t.m, t.c)), esc(srcName[t.src] || t.src), esc(t.ds)].join(","));
    return lines.join("\n");
  };

  K.views = {
    load() { try { K.S.views = JSON.parse(localStorage.getItem("ofin-deck:views") || "[]"); } catch (e) { K.S.views = []; } },
    save(v) { K.S.views = K.S.views.filter((x) => x.name !== v.name).concat(v); try { localStorage.setItem("ofin-deck:views", JSON.stringify(K.S.views)); } catch (e) {} K.emit("views"); },
    del(name) { K.S.views = K.S.views.filter((x) => x.name !== name); try { localStorage.setItem("ofin-deck:views", JSON.stringify(K.S.views)); } catch (e) {} K.emit("views"); },
  };

  K.saveSnapshot = (snap) => K.write("POST", "/api/snapshots", snap, "saldo " + (snap.asset ? snap.asset + " " : "") + String(snap.source || "").toUpperCase() + " atualizado");
  K.loanMark = (id) => K.write("POST", "/api/loans/toggle", { tx_id: id }, "empréstimo marcado/desmarcado");

  K.events = () => memo("events", () => {
    const ev = [];
    for (const t of K.TX) {
      if ((t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000) ev.push({ d: t.d, k: "salario", v: t.a, t });
      else if (t.m === "moradia" && t.c === "aluguel") ev.push({ d: t.d, k: "aluguel", v: t.a, t });
      else if ((t.flowP === "cripto" || t.flowP === "corretora" || t.flowP === "conta_sua_saida") && t.a < -300) ev.push({ d: t.d, k: "investido", v: t.a, t });
      else if (t.flowP === "voltou" && t.a > 300) ev.push({ d: t.d, k: "voltou", v: t.a, t });
      else if (t.flow === "gasto" && K.spendOf(t) > 1500) ev.push({ d: t.d, k: "grande", v: -K.spendOf(t), t });
    }
    return ev;
  });

  K.findings = () => memo("findings", () => {
    const ms = K.months();
    const zeroInc = ms.filter((m) => { const a = K.agg(m); return a.entrouP === 0 && a.ambIn > 1000; });
    const ownSalary = K.TX.filter((t) => t.flowP === "salario_conta_sua");
    const cov = K.coverage();
    const noCard = cov.months.filter((c) => c.card === "sem").length;
    const bigInv = ms.map((m) => ({ m, v: K.agg(m).investido })).sort((a, b) => b.v - a.v)[0];
    const recBad = K.docStatus().filter((x) => !x.r.ok);
    const last = K.latestMonth();
    const bal = last ? K.balance(last) : null;
    const selfIn = {};
    for (const t of K.TX) if (t.flowP === "conta_sua_entrada") { const k = K.norm(t.ds).replace(/-?\d{2}\/\d{2}$/, "").trim(); selfIn[k] = (selfIn[k] || 0) + 1; }
    const selfPattern = Object.entries(selfIn).sort((a, b) => b[1] - a[1]).map(([k]) => k)[0] || null;
    return { zeroInc, noCard, bigInv, recBad, bal, last, selfPattern, ownSalary };
  });

  K.load = () => {
    const D = K.RAW;
    K.TX = D.tx.map((r, ix) => ({ ix, id: r[0], d: r[1], at: K.AT[r[2]] || "BANK", a: r[3], m0: r[4] || "outros", c0: r[5] || "outros", r0: r[6], ds: r[7] || "", sw: !!r[8], ji: !!r[9], k: r[10], intl: !!r[11], fx: r[12], doc: r[13], b: r[14] }));
    for (const t of K.TX) t.dn = K.norm(t.ds);
    K.DOCS = D.docs.map((d, i) => ({ ...d, i }));
    K.S.rules = D.rules.map((r) => ({ ...r }));
    K.S.overrides = new Map((D.overrides || []).map((o) => [o.id, o]));
    K.S.notes = new Map((D.overrides || []).filter((o) => o.note).map((o) => [o.id, o.note]));
    K.S.loans = new Map((D.loans || []).map((id) => [id, true]));
    K.S.closed = new Set((D.closed || []).map((c) => c.m));
    K.S.caveat = new Set((D.closed || []).filter((c) => c.caveat).map((c) => c.m));
    K.S.plan = Object.assign({}, D.plan || {}, { budgets: D.budgets || {} });
    K.S.today = D.today || K.S.today;
    K.S.user = D.user || null;
    K.S.lock = !D.can_write;
    K.S.snaps = (D.snaps || []).map((x) => ({ source: x.source, asset: x.asset, v: +x.value_brl, d: x.taken_at, note: x.note || null }));
    K.VICTIM = null;
    cache.clear();
    classifyAll();
    if (!K.S.month || !K.months().includes(K.S.month)) K.S.month = K.latestMonth();
  };

  K.reload = async () => {
    const res = await fetch("/api/bundle", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error("o servidor respondeu " + res.status);
    const d = await res.json();
    for (const k of Object.keys(RAW)) delete RAW[k];
    Object.assign(RAW, d);
    K.load();
    K.emit("reload");
  };

  K.reclassify = classifyAll;

  K.ready = fetch("/api/bundle", { credentials: "same-origin", cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error("o servidor respondeu " + r.status + (r.status === 403 ? ": entre pelo login" : ""));
    return r.json();
  }).then((d) => {
    Object.assign(RAW, d);
    K.views.load();
    K.load();
    return K;
  });
})();

(function () {
  "use strict";
  const K = window.K, P = window.P, h = P.h;

  const A = {};
  A.avg12 = (m, key) => { const ms = K.months().filter((x) => x < m).slice(-12); if (!ms.length) return null; return ms.reduce((s, x) => s + K.agg(x)[key], 0) / ms.length; };
  A.fechou = (m) => {
    const a = K.agg(m), c = K.monthCov(m);
    const sob = a.sobrouP, avg = A.avg12(m, "sobrouP");
    const inc = a.entrouP + a.rendP;
    const warn = c && !c.complete ? K.covReason(c) : null;
    return { a, sob, avg, inc, warn, good: sob >= 0 && (avg === null || sob >= avg * 0.8) };
  };

  function tabs(list, cur, on) {
    return h("nav", { class: "o-tabs", role: "tablist" }, list.map(([k, l, n]) => h("button", { type: "button", role: "tab", class: "o-tab" + (cur === k ? " on" : ""), "aria-selected": cur === k ? "true" : "false", on: { click: () => on(k) } }, l, n ? h("span", { class: "o-tabn" }, n) : null)));
  }
  function brand() { return h("a", { class: "o-brand", href: "/" }, h("span", { class: "o-logo" }, "ofin")); }
  function emptyIfNone(ctx, root) {
    if (K.TX.length) return false;
    root.append(h("div", { class: "o-page" }, brand(), P.empty(ctx, "nenhum extrato importado", "baixe o primeiro extrato e rode o import. Meses, categorias e regras aparecem sozinhos.")));
    return true;
  }
  const range = (m) => ({ preset: "custom", from: m + "-01", to: K.monthEnd(m) });
  function loadDone() { try { return new Set(JSON.parse(localStorage.getItem("ofin:inbox-done") || "[]")); } catch (e) { return new Set(); } }
  function saveDone(st) { try { localStorage.setItem("ofin:inbox-done", JSON.stringify([...st.done])); } catch (e) {} }

  function inbox(ctx, st, m) {
    const out = [];
    const seen = new Set();
    const add = (o) => { if (!st.done.has(o.id) && !seen.has(o.id)) { seen.add(o.id); out.push(o); } };
    if (!m || m === K.latestMonth()) for (const p of K.pending().filter((p) => !p.later)) add({ id: "pend:" + p.label, w: 9e6, sev: "warn", t: "baixar: " + p.label, b: p.why + " · " + p.where, acts: [["como baixar", (el) => P.popover(ctx, el, P.pendingBox(ctx, {})), "ghost", true]] });
    const months = m ? [m] : K.months().slice(-3);
    for (const mm of months) {
      const a = K.agg(mm);
      if (a.darkN) add({ id: "dark:" + mm, w: a.dark, sev: "warn", t: K.pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " em " + K.mLabel(mm) + " (" + K.moneyK(a.dark) + ")", b: a.uncategorizedTx.slice(0, 3).map((t) => t.ds + " " + K.moneyK(K.spendOf(t))).join(" · "), acts: [["categorizar", () => ctx.openTx(a.uncategorizedTx[0].id), "", true], a.darkN > 1 ? ["ver todos", () => ctx.showTx(Object.assign(range(mm), { dark: true })), "ghost", true] : null].filter(Boolean) });
      const docBad = K.docStatus().filter((x) => !x.r.ok && ((x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === mm || (x.d.t === "fatura" && (x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === K.nextM(mm))));
      for (const x of docBad) add({ id: "rec:" + x.d.i, w: 5e6, sev: "warn", t: (x.d.t === "extrato" ? "o extrato de " + K.mLabel(mm) : "a fatura que fechou em " + K.dLabel(x.d.s.posting_date)) + " não confere", b: x.r.bad.map((r) => r.label + ": dif. " + K.money(r.diff)).join(" · "), acts: [["conferir", () => ctx.openDoc(x.d.i), "", true]] });
    }
    return out.sort((a, b) => b.w - a.w);
  }

  function inboxList(ctx, st, items, render, limit) {
    return h("div", { class: "d10-list" }, items.slice(0, limit || items.length).map((it) => h("article", { class: "d10-item " + it.sev },
      h("div", { class: "grow" }, h("div", { class: "d10-t" }, it.t), h("div", { class: "o-small o-dim" }, it.b)),
      h("div", { class: "d10-acts" }, it.acts.map(([l, fn, cls, keep]) => P.btn(l, async (e) => { const el = e.currentTarget; let ok = true; if (fn) { const r = await fn(el); if (r === false) ok = false; } if (!keep && ok) { st.done.add(it.id); saveDone(st); K.S.log.unshift({ t: "decidido: " + it.t + " → " + l }); render(); } }, (cls || "") + " sm", { disabled: K.S.lock && !keep && fn })), P.btn("depois", () => { st.done.add(it.id); saveDone(st); render(); }, "ghost sm")))));
  }

  function kpiF(ctx, label, value, tone, sub, formula, F) {
    const info = h("button", { type: "button", class: "s-info", "aria-label": "de onde vem este número", title: "de onde vem este número" }, "ⓘ");
    const k = P.kpi({ label, value, tone, sub, badge: info });
    info.addEventListener("click", (e) => { e.stopPropagation(); P.popover(ctx, info, h("div", { class: "o-conflist" }, h("div", { class: "o-pop-h" }, "como é calculado"), h("div", { class: "o-small" }, formula), F ? P.btn("ver " + (K.filter(K.TX, F).length === 1 ? "o lançamento" : "os " + K.pl(K.filter(K.TX, F).length, "lançamento")), () => ctx.showTx(F), "ghost sm") : null)); });
    return k;
  }

  function paychecks(ctx, m, withGoal) {
    const pl = K.S.plan;
    const pays = K.txOfMonth(m).filter((t) => (t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000);
    if (!pays.length) return h("p", { class: "o-small o-dim" }, "nenhum salário acima de R$ 1.000 neste mês.");
    return h("div", { class: "s-pays" }, pays.map((t) => {
      const end = new Date(Date.parse(t.d) + 5 * 864e5).toISOString().slice(0, 10);
      const w = K.TX.filter((x) => x.d >= t.d && x.d <= end && x.id !== t.id);
      const inv = -w.filter((x) => ["cripto", "corretora", "conta_sua_saida"].includes(x.flowP)).reduce((s, x) => s + x.a, 0);
      const gasto = w.filter((x) => x.flow === "gasto").reduce((s, x) => s + K.spendOf(x), 0);
      const goal = withGoal && pl.btc ? pl.btc / Math.max(1, pays.length) : null;
      return h("button", { type: "button", class: "s-pay", on: { click: () => ctx.openTx(t.id) } },
        h("span", { class: "o-num" }, "dia " + t.d.slice(8) + " ", h("b", { class: "pos" }, K.moneyK(t.a))),
        h("span", { class: "d4-split" }, h("i", { class: "inv", style: { flex: Math.max(0.01, inv) } }), h("i", { class: "out", style: { flex: Math.max(0.01, gasto) } }), h("i", { class: "rest", style: { flex: Math.max(0.01, t.a - inv - gasto) } })),
        h("span", { class: "o-small" }, "nos 5 dias seguintes: investiu ", h("b", { class: "acc" }, K.moneyK(inv)), goal == null ? "" : " (meta " + K.moneyK(goal) + (inv >= goal * 0.9 ? " ✓" : "") + ")", " · gastou " + K.moneyK(gasto)));
    }));
  }

  const avgPrior = (ser) => { const prior = ser.slice(-13, -1); return prior.reduce((s, x) => s + x, 0) / Math.max(1, prior.length); };
  const tiny = (v, avg) => Math.abs(v) < 1 && Math.abs(avg) < 1;
  function envelopes(ctx, m, onOpen) {
    const a = K.agg(m), last24 = K.months().filter((x) => x <= m).slice(-24);
    const special = [
      { l: "sem categoria", v: a.dark, ser: last24.map((x) => K.agg(x).dark), tone: "warn", n: a.darkN, act: () => ctx.showTx(Object.assign(range(m), { dark: true })) },
      { l: "foi pra investimentos", v: a.investido, ser: last24.map((x) => K.agg(x).investido), tone: "acc", act: () => ctx.showTx(Object.assign(range(m), { flows: ["cripto", "corretora", "conta_sua_saida"], internal: true })) },
      { l: "voltou dos investimentos", v: a.voltou + a.ambIn, ser: last24.map((x) => K.agg(x).voltou + K.agg(x).ambIn), tone: "pos", act: () => ctx.showTx(Object.assign(range(m), { flows: ["voltou", "conta_sua_entrada"], internal: true })) },
    ].filter((x) => !tiny(x.v, avgPrior(x.ser)));
    const megas = Object.keys(K.agg("*").byMega).filter((x) => !K.DARK.includes(x)).sort((x, y) => (a.byMega[y] || 0) - (a.byMega[x] || 0));
    return h("div", { class: "d9-wall" },
      special.map((x) => h("button", { type: "button", class: "d9-env special " + x.tone, on: { click: x.act } }, h("div", { class: "d9-el" }, x.l, x.n ? P.chip(String(x.n), "warn") : null), h("div", { class: "o-num d9-ev" }, K.moneyK(x.v)), P.spark(x.ser, { w: 150, h: 30 }))),
      megas.map((mg) => {
        const ser = last24.map((x) => K.agg(x).byMega[mg] || 0), v = a.byMega[mg] || 0;
        const avg = avgPrior(ser), bud = K.S.plan.budgets[mg], hot = avg > 100 && v > avg * 1.5 && v - avg > 100;
        if (tiny(v, avg)) return null;
        return h("button", { type: "button", class: "d9-env" + (hot ? " hot" : ""), on: { click: () => onOpen(mg) } },
          h("div", { class: "d9-el" }, K.megaLabel(mg), hot ? P.chip("1,5× a média", "warn") : null), h("div", { class: "o-num d9-ev" }, K.moneyK(v)), h("div", { class: "o-small o-dim" }, "média de 12 meses " + K.moneyK(avg)),
          bud ? h("div", { class: "d9-bud" }, h("i", { class: v > bud ? "over" : "", style: { width: Math.min(100, (v / bud) * 100) + "%" } }), h("span", { class: "o-small" }, K.moneyK(v) + " de " + K.moneyK(bud))) : null, P.spark(ser, { w: 150, h: 30 }));
      }));
  }

  const HABIT = ["alimentacao", "compra_loja", "compra_online", "assinatura", "transporte", "doacao"];
  function envDetail(ctx, st, mg, m, back) {
    const ms = K.months().filter((x) => x <= m).slice(-24);
    const txs = K.TX.filter((t) => t.flow === "gasto" && t.m === mg && t.d.slice(0, 7) >= ms[0] && t.d.slice(0, 7) <= m);
    const merch = {}; for (const t of txs) { const k = K.catLabel(t.m, t.c); merch[k] = (merch[k] || 0) + K.spendOf(t); }
    const tot = txs.reduce((s, t) => s + K.spendOf(t), 0);
    const max = Math.max(1, ...ms.map((y) => K.agg(y).byMega[mg] || 0));
    const rules = K.S.rules.filter((r) => r.mega === mg);
    const bud = h("input", { type: "number", step: 50, min: 0, value: K.S.plan.budgets[mg] || "", placeholder: "sem limite", "aria-label": "limite mensal", on: { change: async (e) => { const r = await K.saveBudget(mg, +e.target.value || null); r.ok ? P.toast(ctx, "limite salvo") : P.toast(ctx, r.why, "err"); } } });
    return h("div", { class: "s-env" },
      h("div", { class: "o-row" }, P.btn(h("span", null, P.icon("back"), " categorias"), back, "ghost sm"), h("h3", { class: "o-h3" }, K.megaLabel(mg)), h("label", { class: "o-inline o-small" }, "limite por mês ", bud)),
      h("div", { class: "d9-series" }, ms.map((x) => { const v = K.agg(x).byMega[mg] || 0; const c = K.monthCov(x); return h("button", { type: "button", class: "d9-col" + (x === m ? " cur" : "") + (c && c.card === "sem" ? " o-hatch" : ""), title: K.mLabel(x) + ": " + K.money(v), on: { click: () => { K.S.month = x; K.emit("month"); } } }, h("i", { style: { height: (v / max) * 100 + "%" } }), h("span", null, K.mLabel(x).slice(0, 1))); })),
      h("div", { class: "o-two" },
        h("section", null, h("h4", null, "o que mais pesa (24 meses)"), h("table", { class: "o-table dense" }, h("tbody", null, Object.entries(merch).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => h("tr", { class: "o-click", on: { click: () => ctx.showTx({ preset: "tudo", megas: [mg], q: k }) } }, h("td", null, k), h("td", { class: "o-r o-num" }, K.money(v))))))),
        h("section", null,
          HABIT.includes(mg) ? [h("h4", null, "custo do hábito"), h("p", { class: "o-small" }, "média de " + K.moneyK(tot / ms.length) + " por mês. Pra pagar isso pra sempre só com rendimento, precisaria de " + K.moneyK((tot / ms.length) * 300) + " guardados (25 vezes o gasto de um ano).")] : null,
          h("h4", null, rules.length ? "regras que mandam lançamentos pra cá (" + K.int(rules.length) + ")" : "nenhuma regra manda lançamentos pra cá"), h("div", { class: "o-small" }, rules.slice(0, 8).map((r) => h("div", null, P.ruleText(r) + " → " + K.catLabel(r.mega, r.category), " ", P.btn("abrir", () => ctx.openRule(r.id), "ghost sm")))))),
      P.txTable(ctx, txs, { pageSize: 20, state: st.envTx || (st.envTx = { page: 0, sel: new Set(), sort: "data", dir: "desc" }), select: true, showCount: true }));
  }

  function pivot(ctx, st, F, onCell) {
    const ms = K.months().filter((m) => (!F.from || K.monthEnd(m) >= F.from) && (!F.to || m + "-01" <= F.to)).slice(-12);
    const groups = {};
    for (const m of ms) for (const [k, v] of Object.entries(K.agg(m).byMega)) groups[k] = (groups[k] || 0) + v;
    const rows = Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const max = Math.max(1, ...ms.flatMap((m) => rows.map((r) => K.agg(m).byMega[r] || 0)));
    const sumRow = (l, f, cls) => h("tr", { class: "d5-sum" }, h("td", null, l), ms.map((m) => h("td", { class: "o-r o-num " + cls }, K.moneyK(f(m)).replace("R$ ", ""))), h("td", { class: "o-r o-num" }, K.moneyK(ms.reduce((s, m) => s + f(m), 0))));
    return h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense d5-pivot" },
      h("thead", null, h("tr", null, h("th", null, "grupo"), ms.map((m) => { const c = K.monthCov(m); return h("th", { class: "o-r" + (c && !c.complete ? " o-hatch" : ""), title: c && !c.complete ? K.covReason(c) : "" }, K.mLabel(m).replace("/20", "/")); }), h("th", { class: "o-r" }, "total"))),
      h("tbody", null,
        sumRow("entrou", (m) => K.agg(m).entrouP + K.agg(m).rendP, "pos"), sumRow("investiu (foi − voltou)", (m) => K.agg(m).investLiq, "acc"),
        rows.map((r) => h("tr", { class: K.DARK.includes(r) ? "d5-dark" : "" }, h("td", null, K.megaLabel(r)), ms.map((m) => { const v = K.agg(m).byMega[r] || 0; const on = st.cell && st.cell.m === m && st.cell.r === r; return h("td", { class: "o-r o-num d5-c" + (on ? " on" : ""), style: { "--a": (v / max).toFixed(3) }, tabindex: 0, on: { click: () => onCell(on ? null : { m, r }) } }, v ? K.moneyK(v).replace("R$ ", "") : ""); }), h("td", { class: "o-r o-num" }, K.moneyK(groups[r])))),
        sumRow("gastos por categoria (cartão pela data da compra)", (m) => K.agg(m).spend, "neg"), ms.some((m) => K.agg(m).vale) ? sumRow("… destes, pagos com o vale-refeição", (m) => K.agg(m).vale, "neg") : null, sumRow("saiu da conta pra gastar (cartão quando a fatura foi paga)", (m) => K.agg(m).gastou, "neg"), sumRow("diferença: cartão pago × comprado", (m) => K.agg(m).gastou - (K.agg(m).spend - K.agg(m).vale), ""), sumRow("sobrou", (m) => K.agg(m).guardou, ""))));
  }

  function makeAsk(ctx) {
    const MON_RE = /(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*\/?\s*(\d{4})/i;
    const parseM = (s) => { const mm = s.match(MON_RE); if (!mm) return null; const i = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"].indexOf(mm[1].toLowerCase().slice(0, 3)); return mm[2] + "-" + String(i + 1).padStart(2, "0"); };
    const allYears = () => [...new Set(K.months().map((x) => x.slice(0, 4)))];
    const byYear = (title, ys, cols) => ({ title, body: () => h("table", { class: "o-table dense" },
      h("thead", null, h("tr", null, h("th", null, "ano"), cols.map(([l]) => h("th", { class: "o-r" }, l)))),
      h("tbody", null, ys.map((y) => { const ms = K.months().filter((x) => x.startsWith(y)); return h("tr", null, h("td", null, y), cols.map(([, f, cls]) => h("td", { class: "o-r o-num " + (cls || "") }, K.money(ms.reduce((acc, x) => acc + f(K.agg(x)), 0))))); }))) });
    return (q) => {
      const s = K.norm(q.trim()).replace(/[?!.]+$/, ""), pm = parseM(s), m = pm || K.S.month;
      const years = (s.match(/\b20\d\d\b/g) || []).filter((y) => !pm || !s.includes("/" + y));
      const ys = years.length ? years : allYears();
      if (/fechou|como foi/.test(s)) return { go: () => ctx.goMonth(m), title: "abrindo " + K.mLong(m) };
      if (/baixar/.test(s)) return { title: "o que baixar", body: () => P.pendingBox(ctx, {}) };
      if (/sem destino|sem categoria|faxina|categorizar/.test(s)) return { go: () => ctx.showTx({ preset: "tudo", dark: true }), title: "sem categoria" };
      if (/confiar|confianca/.test(s)) return { title: "posso confiar em " + K.mLabel(m) + "?", body: () => h("div", null, P.confChip(m, ctx), P.confList(K.confidence(m), ctx)) };
      if (/\bganhei\b|\bganho\b|\bsalario\b|quanto entrou/.test(s)) return byYear("quanto entrou por ano", ys, [["salário", (a) => (a.flows.salario || 0) + a.salaryOwn, "pos"], ["entrou (salário e outras entradas)", (a) => a.entrouP, "pos"]]);
      if (/\binvesti\b|\binvestiu\b|\binvestimentos?\b/.test(s)) return byYear("quanto foi pra investimentos por ano", ys, [["foi", (a) => a.investido, "acc"], ["voltou", (a) => a.voltou + a.ambIn, "pos"], ["investiu (foi − voltou)", (a) => a.investLiq, "acc"]]);
      if (/\bsobrou\b|\bsobra\b|\bsobraram\b/.test(s)) {
        if (years.length && !pm) return byYear("quanto sobrou por ano", years, [["entrou", (a) => a.entrouP + a.rendP, "pos"], ["gastou", (a) => a.gastou, "neg"], ["sobrou", (a) => a.guardou, ""]]);
        const a = K.agg(m), inc = a.entrouP + a.rendP;
        return { title: "quanto sobrou em " + K.mLong(m), body: () => h("div", { class: "o-row" }, h("span", null, a.guardou >= 0 ? "sobraram " + K.money(a.guardou) + " depois dos gastos" + (a.noIncome ? "" : " (" + K.pct(a.guardou / inc) + " do que entrou)") : "gastou " + K.money(-a.guardou) + " a mais do que entrou"), P.btn("abrir o mês", () => ctx.goMonth(m), "ghost sm")) };
      }
      if (/cripto|bitcoin|btc|binance/.test(s)) return byYear("cripto por ano", ys, [["foi", (a) => a.cripto, "acc"], ["voltou", (a) => a.voltou, "pos"]]);
      if (/^regra/.test(s)) return { go: () => ctx.openRules(s.replace(/^regra\s*/, "")), title: "regras" };
      if (/conferir/.test(s)) { const d = K.coverage().ex.get(m); return { go: () => d && ctx.openDoc(d.i), title: "conferir " + K.mLabel(m) }; }
      if (/maior gasto|maiores/.test(s)) return { go: () => ctx.showTx(Object.assign(range(m), { flows: ["gasto"], sort: "valor" })), title: "maiores gastos" };
      const term = s.replace(MON_RE, " ").replace(/\b20\d\d\b/g, " ").replace(/^\s*quanto (eu )?(gastei|gasto|paguei|pago|torrei)\s*(com|de|em|no|na|nos|nas)?(\s+|$)/, "").replace(/\bvs\.?\b|\bem\b|\bx\b/g, " ").replace(/\s+/g, " ").trim();
      if (!term && /\b(gastei|gasto|gastou)\b/.test(s)) return byYear("quanto gastou por ano", ys, [["gastou (conta + fatura paga)", (a) => a.gastou, "neg"]]);
      if (term) {
        const tys = years.length ? years : allYears().slice(-2);
        const hit = (t) => t.flow === "gasto" && (t.dn.includes(term) || K.norm(K.catLabel(t.m, t.c)).includes(term) || K.norm(K.megaLabel(t.m)).includes(term));
        const per = tys.map((y) => { const txs = K.TX.filter((t) => t.d.startsWith(y) && hit(t)); return { y, v: txs.reduce((acc, t) => acc + K.spendOf(t), 0), n: txs.length, ms: Array.from({ length: 12 }, (_, i) => txs.filter((t) => +t.d.slice(5, 7) === i + 1).reduce((acc, t) => acc + K.spendOf(t), 0)) }; });
        const cardFrom = [...K.coverage().fa.keys()].sort()[0];
        const cardNote = cardFrom && tys.some((y) => y + "-01" < cardFrom) && K.TX.some((t) => t.at === "CREDIT" && hit(t));
        if (per.some((p) => p.n)) return { title: "“" + term + "” " + tys.join(" vs "), body: () => h("div", { class: "o-row" }, per.map((p) => h("div", null, h("b", null, p.y), h("div", { class: "o-num" }, K.money(p.v)), h("div", { class: "o-dim o-small" }, K.pl(p.n, "lançamento")), P.spark(p.ms, { w: 150, h: 32 }))), P.btn("ver lançamentos", () => ctx.showTx({ preset: "tudo", q: term }), "ghost sm"), cardNote ? h("div", { class: "o-dim o-small" }, "antes de " + K.mLabel(cardFrom) + " o cartão não aparece") : null) };
      }
      return { title: "não entendi", body: () => h("div", { class: "o-small" }, "tente: quanto gastei com uber · delivery 2025 vs 2026 · quanto ganhei em 2025 · quanto investi em 2026 · quanto sobrou · cripto 2025 · maior gasto em jul/2026 · posso confiar em ago/2024 · o que baixar · sem categoria · regra uber · conferir out/2026 · como fechou set/2025") };
    };
  }

  const PLAN_FROM = "2025-01";
  const APP = {
    build(root, ctx) {
      const st = { tab: "mes", sub: "cat", env: null, F: Object.assign({ preset: "mes" }, K.presetRange("mes", K.S.month)), tx: { page: 0, sel: new Set(), sort: "data", dir: "desc" }, rules: {}, docs: {}, doc: null, done: new Set(), cell: null, cur: 0, day: null, sk: { open: new Set() }, pst: null, editPlan: false, ans: null, pivotOpen: true };
      const drawer = P.drawer(ctx);
      const ask = makeAsk(ctx);
      let player = null;
      ctx.openTx = (id) => drawer.open(id);
      ctx.openDoc = (i) => { st.tab = "docs"; st.doc = i; render(); };
      ctx.openRule = (id) => { st.tab = "regras"; st.rules.q = (K.S.rules.find((r) => r.id === id) || {}).pattern || ""; st.rules.show = "todas"; render(); };
      ctx.openRules = (q) => { st.tab = "regras"; if (q === "problemas") st.rules.show = "problemas"; else st.rules.q = q || ""; render(); };
      ctx.showTx = (f) => { st.tab = "lanc"; st.F = Object.assign({ preset: "tudo" }, f); st.cell = null; st.tx.page = 0; st.cur = 0; if (f.sort) { st.tx.sort = f.sort; st.tx.dir = "desc"; } render(); };
      ctx.goMonth = (m) => { K.S.month = m; st.tab = "mes"; st.env = null; st.doc = null; st.day = null; if (st.mtx) st.mtx.sel.clear(); K.emit("month"); };
      ctx.st = st;
      const render = () => {
        if (player) { player.teardown(); player = null; }
        root.textContent = "";
        if (emptyIfNone(ctx, root)) return;
        const nInbox = inbox(ctx, st, null).length;
        const q = h("input", { class: "s-ask", id: "s-ask", placeholder: "pergunte ou vá… (/)", "aria-label": "pergunte", on: { keydown: (e) => { if (e.key === "Enter" && q.value.trim()) { const r = ask(q.value); if (r.go) { st.ans = null; r.go(); } else { st.ans = r; render(); } } if (e.key === "Escape") { st.ans = null; render(); } } } });
        root.append(h("header", { class: "s-top" }, brand(),
          tabs([["mes", "mês"], ["caixa", "caixa", nInbox], ["lanc", "lançamentos"], ["fluxo", "fluxo"], ["docs", "documentos"], ["regras", "regras"]], st.tab, (k) => { st.tab = k; st.doc = null; st.env = null; render(); }),
          h("div", { class: "s-tools" }, h("div", { class: "s-askwrap" }, P.icon("search"), q), P.hideBtn(ctx), h("a", { class: "s-user o-small o-dim", href: "/logout", title: "sair" + (K.S.user ? " (" + K.S.user + ")" : "") }, "sair"))));
        if (K.S.lock) root.append(h("div", { class: "s-lockbar" }, P.lockNote()));
        if (st.ans) root.append(h("div", { class: "s-answer" }, h("div", { class: "o-row" }, h("b", null, st.ans.title), h("span", { class: "grow" }), P.btn(P.icon("x"), () => { st.ans = null; render(); }, "ghost sm", { "aria-label": "fechar resposta" })), st.ans.body ? st.ans.body() : null));
        const main = h("main", { class: "s-main" });
        root.append(main, drawer);
        const nav = root.querySelector(".s-top .o-tabs"), onTab = nav && nav.querySelector(".o-tab.on");
        if (onTab && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, onTab.offsetLeft - nav.offsetLeft - 24);
        if (st.tab === "mes") month(main);
        else if (st.tab === "caixa") { const it = inbox(ctx, st, null); main.append(h("div", { class: "o-page" }, h("h2", { class: "o-h2" }, it.length ? K.pl(it.length, "pendência", "pendências") : "em dia"), it.length ? inboxList(ctx, st, it, render) : h("p", null, "nenhuma pendência."), K.S.log.length ? h("details", { class: "d10-log" }, h("summary", null, "decidido nesta sessão (" + K.S.log.length + ")"), K.S.log.slice(0, 20).map((l) => h("div", { class: "o-small" }, l.t))) : null)); }
        else if (st.tab === "lanc") ledger(main);
        else if (st.tab === "fluxo") flow(main);
        else if (st.tab === "docs") main.append(h("div", { class: "o-page" }, st.doc != null ? P.docDetail(ctx, st.doc, { back: () => { st.doc = null; render(); } }) : [
          h("div", { class: "d6-grid" }, h("section", { class: "o-panel" }, h("h3", { class: "o-h3" }, "cobertura: cada mês precisa de 3 PDFs"), P.coverageMatrix(ctx, { onMonth: (m) => ctx.goMonth(m) })), h("section", { class: "o-panel" }, P.pendingBox(ctx, {}))),
          (() => { const all = K.docStatus(), bad = all.filter((x) => !x.r.ok); return h("section", { class: "o-panel" }, bad.length ? [h("h3", { class: "o-h3" }, K.int(bad.length) + " de " + K.pl(all.length, "PDF") + (bad.length === 1 ? " não confere" : " não conferem") + " com o que o próprio PDF imprime"), h("div", { class: "d6-wall somebad" }, all.map(({ d, r }) => h("button", { type: "button", class: "d6-doc " + (r.ok ? "ok" : "bad") + " " + d.t, title: d.fn + (r.ok ? ": confere" : ": não confere"), on: { click: () => ctx.openDoc(d.i) } }, d.t === "extrato" ? "E" : "F")))] : h("h3", { class: "o-h3" }, all.length === 1 ? "o PDF confere" : "os " + K.pl(all.length, "PDF") + " conferem")); })(),
          P.docList(ctx, { state: st.docs })]));
        else if (st.tab === "regras") main.append(h("div", { class: "o-page" }, h("h2", { class: "o-h2" }, "regras"), P.ruleEditor(ctx, { state: st.rules })));
      };
      const month = (main) => {
        const m = K.S.month, F = A.fechou(m), a = F.a, c = K.monthCov(m), closed = K.S.closed.has(m), prev = K.agg(K.prevM(m));
        const selKey = m + "|" + (st.env || "");
        if (st.selKey !== selKey) { st.selKey = selKey; for (const x of [st.mtx, st.envTx]) if (x) { x.sel.clear(); x.page = 0; } }
        const planOn = m >= PLAN_FROM;
        const ms = K.months().slice().reverse();
        const rail = h("aside", { class: "d2-rail" }, h("div", { class: "o-flabel" }, "mês · sobrou"), ms.map((x) => {
          const cx = K.monthCov(x), ax = K.agg(x), s = K.S.closed.has(x) ? "fechado" : cx && cx.complete ? "pronto" : cx && cx.card === "sem" ? "sem cartão" : "aberto";
          return h("button", { type: "button", class: "d2-m" + (x === m ? " on" : "") + " " + s.replace(" ", "-"), on: { click: () => ctx.goMonth(x) } }, h("span", { class: "d2-ml" }, K.mLabel(x)), h("span", { class: "o-num d2-mv " + (ax.sobrouP >= 0 ? "pos" : "neg") }, K.moneyK(ax.sobrouP)), h("span", { class: "d2-ms" }, s));
        }));
        const sheet = h("div", { class: "d2-main" });
        main.append(h("div", { class: "d2-body" }, rail, sheet));
        const r0 = range(m);
        const d = (cur, p, inv) => p ? h("span", { class: "o-delta " + ((cur >= p) !== !!inv ? "up" : "down") }, (cur >= p ? "▲" : "▼") + " " + K.moneyK(Math.abs(cur - p)) + " vs " + K.mLabel(K.prevM(m)).slice(0, 3)) : null;
        const att = inbox(ctx, st, m);
        sheet.append(
          h("section", { class: "s-strip" }, P.balanceLine(ctx, { from: K.months().slice(-24)[0] + "-01", floor: K.S.plan.floor, w: 1000, h: 110, events: K.events().filter((e) => e.k === "investido" || e.k === "voltou" || e.k === "salario"), onEvent: (e) => ctx.goMonth(e.d.slice(0, 7)), onPick: (mm) => K.months().includes(mm) && ctx.goMonth(mm) }), h("div", { class: "o-small o-dim" }, "saldo do Itaú dia a dia, 24 meses" + (K.S.plan.floor ? " · tracejado: saldo mínimo de " + K.moneyK(K.S.plan.floor) : "") + " · pontos: salário, ida e volta de investimentos · clique pra ir ao mês")),
          h("div", { class: "d2-sheethead" }, h("div", null, h("div", { class: "o-eyebrow" }, "folha do mês"), h("h1", { class: "o-h1" }, K.mLong(m))), h("div", { class: "o-row" }, closed ? P.chip(K.S.caveat.has(m) ? "fechado com ressalva" : "fechado", "ok") : c && c.complete ? P.chip("pronto pra fechar", "ok") : P.chip("aberto", "warn"), P.confChip(m, ctx))),
          (() => {
            const inv = a.investLiq, sv = a.saldoVar;
            const s1 = a.noIncome ? "Quase nada entrou no Itaú este mês (" + K.moneyK(F.inc) + "); gastou " + K.moneyK(a.gastou) + " do saldo." : F.sob >= 0 ? "Sobraram " + K.moneyK(F.sob) + " depois dos gastos (" + K.pct(F.sob / F.inc) + " do que entrou)." : "Gastou " + K.moneyK(-F.sob) + " a mais do que entrou.";
            const s2 = F.avg != null && !a.noIncome ? " Nos 12 meses antes " + (F.avg >= 0 ? "sobravam em média " + K.moneyK(F.avg) : "faltavam em média " + K.moneyK(-F.avg)) + "." : "";
            const bits = [inv >= 0.5 ? "investiu " + K.moneyK(inv) : inv <= -0.5 ? K.moneyK(-inv) + " voltaram dos investimentos" : "não investiu nada"];
            if (a.emprestLiq >= 0.5) bits.push("emprestou " + K.moneyK(a.emprestLiq)); else if (a.emprestLiq <= -0.5) bits.push("te devolveram " + K.moneyK(-a.emprestLiq) + " de empréstimos");
            const s3 = bits.join(", ") + (Math.abs(sv) < 0.5 ? " e o saldo da conta não mudou." : " e o saldo da conta " + (sv >= 0 ? "subiu " : "caiu ") + K.moneyK(Math.abs(sv)) + ".");
            const noEx = c && c.miss.some((x) => x.k === "extrato");
            return h("p", { class: "d2-verdict " + (F.good ? "good" : "bad") }, s1 + s2 + " " + s3.charAt(0).toUpperCase() + s3.slice(1), noEx ? h("span", { class: "d2-warn" }, " O extrato deste mês ainda não chegou: estes números vão mudar.") : null);
          })(),
          (() => {
            const invBack = a.investLiq <= -0.005, loanBack = a.emprestLiq <= -0.005, back = a.voltou + a.ambIn;
            return h("div", { class: "s-eq" },
              kpiF(ctx, "entrou", K.money(F.inc), "pos", a.salaryOwn ? "inclui " + K.moneyK(a.salaryOwn) + " de salário por PIX da sua outra conta" : d(F.inc, prev.entrouP + prev.rendP), "salário, outras entradas e rendimento do CDB que caíram na conta. Não conta o vai-e-vem automático do CDB nem dinheiro voltando dos investimentos (cripto, corretora, sua conta em outro banco): isso entra no 'investiu', descontando." + (a.salaryOwn ? " PIX da sua conta em outro banco perto do dia 15 ou do fim do mês, entre R$ 1k e R$ 7k, num mês sem salário por TED, contam como salário: " + K.money(a.salaryOwn) + "." : ""), Object.assign({}, r0, { flows: ["salario", "salario_conta_sua", "renda_outra", "rendimento"], internal: true })),
              h("span", { class: "d3-op" }, "="),
              kpiF(ctx, "gastou", K.money(a.gastou), "neg", "conta " + K.moneyK(a.gastoConta) + " + fatura paga " + K.moneyK(a.faturaPaga), "o que saiu da conta pra gastar: débitos da conta (sem transferências entre suas contas e sem o CDB automático) + a fatura do cartão paga neste mês (" + K.money(a.faturaPaga) + "). As compras feitas no cartão neste mês (" + K.money(a.card) + " até agora) entram quando a fatura delas for paga; o detalhe por categoria fica em 'categorias'.", Object.assign({}, r0, { flows: ["gasto", "fatura_paga"], internal: true, acc: ["conta"] })),
              h("span", { class: "d3-op" }, invBack ? "−" : "+"),
              kpiF(ctx, invBack ? "voltou dos investimentos" : "investiu", K.money(Math.abs(a.investLiq)), invBack ? "pos" : "acc", back ? "foi " + K.moneyK(a.investido) + " · voltou " + K.moneyK(back) : "nada voltou", "o que foi pra investimentos (cripto, corretora, sua conta em outro banco) menos o que voltou de lá." + (invBack ? " Neste mês voltou mais do que foi." : ""), Object.assign({}, r0, { flows: ["cripto", "corretora", "conta_sua_saida", "voltou", "conta_sua_entrada"], internal: true })),
              a.emprestou || a.devolveram ? [h("span", { class: "d3-op" }, loanBack ? "−" : "+"), kpiF(ctx, loanBack ? "te devolveram" : "emprestou", K.money(Math.abs(a.emprestLiq)), loanBack ? "pos" : "acc", (() => { const open = K.loansOpen(K.monthEnd(m)); return open.length ? "a receber: " + open.map((p) => p.who + " " + K.moneyK(p.open)).join(", ") : "nada a receber"; })(), "dinheiro que você emprestou neste mês menos o que te devolveram. Não é gasto: é dinheiro que alguém te deve.", Object.assign({}, r0, { flows: ["emprestou", "devolveram"], internal: true }))] : null,
              h("span", { class: "d3-op" }, "+"),
              (() => { const b = K.balance(m); const ok = b && b.open != null ? Math.abs(b.close - b.open - a.saldoVar) < 0.01 : null; return kpiF(ctx, "saldo da conta", K.money(a.saldoVar, { sign: true }), a.saldoVar >= 0 ? "pos" : "neg", b ? K.moneyK(b.open) + " → " + K.moneyK(b.close) + (ok ? " ✓ bate com o extrato" : ok === false ? " ✗ não bate" : "") : "sem extrato", "entrou − gastou − investiu" + (a.emprestou || a.devolveram ? " − emprestou" : "") + (Math.abs(a.outrosInt) >= 0.01 ? " + outras movimentações entre contas (" + K.money(a.outrosInt) + ")" : "") + " = quanto o saldo da conta Itaú mudou (conta + CDB automático). Confere com o saldo inicial e final que o extrato imprime.", null); })());
          })(),
          a.ambIn >= 500 ? h("div", { class: "o-alert" }, K.money(a.ambIn) + " chegaram por PIX da sua conta em outro banco. Contei como dinheiro voltando dos investimentos, não como renda.") : null,
          (() => { const early = K.txOfMonth(m).filter((t) => t.m === "moradia" && t.cm !== m), prior = K.txOfComp(m).filter((t) => t.m === "moradia" && !t.d.startsWith(m)); if (!early.length && !prior.length) return null; return h("div", { class: "o-alert" }, early.map((t) => "o aluguel de " + K.mLabel(t.cm) + " (" + K.moneyK(-t.a) + ") foi pago adiantado em " + K.dShort(t.d) + ": sai do saldo deste mês, mas conta em moradia de " + K.mLabel(t.cm) + ". ").join(""), prior.map((t) => "o aluguel deste mês foi pago em " + K.dLabel(t.d) + ", no mês anterior: conta aqui em moradia, mas saiu do saldo de " + K.mLabel(t.d.slice(0, 7)) + ".").join(" ")); })(),
          a.salaryOwn > 0 ? (() => { const own = K.txOfMonth(m).filter((t) => t.flowP === "salario_conta_sua"); const mid = own.some((t) => Math.abs(+t.d.slice(8) - 15) <= 2), end = own.some((t) => Math.abs(+t.d.slice(8) - 15) > 2); return h("div", { class: "o-alert" }, K.money(a.salaryOwn) + " chegaram por PIX da sua conta em outro banco perto " + (mid && end ? "do dia 15 e do fim do mês" : mid ? "do dia 15" : "do fim do mês") + ": contei como salário."); })() : null,
          att.length ? h("section", { class: "s-att" }, h("div", { class: "o-row" }, h("h3", { class: "o-h3" }, "pede sua atenção"), h("span", { class: "grow" }), att.length > 3 ? P.btn("ver as " + att.length, () => { st.tab = "caixa"; render(); }, "ghost sm") : null), inboxList(ctx, st, att, render, 3)) : null,
          h("div", { class: "d2-grid" },
            h("section", { class: "o-panel" }, h("h3", { class: "o-h3" }, "pra onde foi o dinheiro da conta"), P.waterfall(ctx, m, { onStep: (k) => ctx.showTx(Object.assign({}, r0, { flows: [k], internal: true, acc: ["conta"] })) }), h("div", { class: "o-dim o-small" }, "fatura paga na conta: " + K.money(a.faturaPaga) + " · compras no cartão com data deste mês: " + K.money(a.card))),
            h("section", { class: "o-panel" }, h("div", { class: "o-row" }, h("h3", { class: "o-h3" }, "o plano"), h("span", { class: "grow" }), P.btn(st.editPlan ? "pronto" : "editar metas", () => { st.editPlan = !st.editPlan; render(); }, "ghost sm")), st.editPlan ? P.planSettings(ctx) : null, planOn ? P.planBox(ctx, m, { latest: m === K.latestMonth() }) : h("p", { class: "o-small o-dim" }, "metas de hoje não valem pra esse mês."), h("h4", null, "salários do mês"), paychecks(ctx, m, planOn))),
          h("section", { class: "o-panel d2-close" }, h("h3", { class: "o-h3" }, "fechar " + K.mLabel(m)), checklist(m)),
          tabs([["cat", "categorias"], ["lanc", "lançamentos do mês", K.txOfMonth(m).length], ["dias", "dias"], ["docs", "documentos do mês"]], st.sub, (k) => { st.sub = k; st.env = null; render(); }),
          st.sub === "cat" && c && c.card !== "ok" ? h("div", { class: "o-small o-dim" }, "categorias pela data da compra; " + K.covReason(c) + ".") : null,
          st.sub === "cat" && (a.vale || a.valeIn) ? h("div", { class: "o-small o-dim" }, "inclui " + K.money(a.vale) + " pagos com o vale-refeição (Swile), que não passa pela conta; o vale recebeu " + K.money(a.valeIn) + " neste mês.") : null,
          st.sub === "cat" ? (st.env ? envDetail(ctx, st, st.env, m, () => { st.env = null; render(); }) : envelopes(ctx, m, (mg) => { st.env = mg; render(); })) :
            st.sub === "lanc" ? P.txTable(ctx, K.filter(K.txOfMonth(m), { internal: true }), { state: st.mtx || (st.mtx = { page: 0, sel: new Set(), sort: "valor", dir: "desc" }), select: true, pageSize: 30, showCount: true }) :
              st.sub === "dias" ? h("div", { class: "o-two" }, P.heatmap(ctx, m, { day: st.day, onDay: (dd) => { st.day = dd; render(); } }), st.day ? h("div", null, h("h4", null, K.dLabel(st.day)), P.txTable(ctx, K.TX.filter((t) => t.d === st.day && !t.sw), { pageSize: 20, noSrc: true, empty: "nada neste dia" })) : h("p", { class: "o-dim o-small" }, "clique num dia")) :
                h("div", null, K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === m || (x.d.t === "fatura" && k === K.nextM(m)); }).map((x) => h("button", { type: "button", class: "d2-doc", on: { click: () => ctx.openDoc(x.d.i) } }, x.d.t === "extrato" ? "extrato " + K.mLabel(m) : "fatura que fecha " + K.dLabel(x.d.s.posting_date), " ", x.r.ok ? P.chip("confere", "ok") : P.chip("não confere", "warn")))));
      };
      const checklist = (m) => {
        const c = K.monthCov(m), a = K.agg(m), closed = K.S.closed.has(m), wf = K.waterfall(m), na = c && c.card === "na";
        const docs = K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === m || (x.d.t === "fatura" && k === K.nextM(m)); });
        const steps = [
          { done: c && c.complete, t: c && c.complete ? (na ? "o extrato está no ofin · sem fatura de cartão nesse período" : "extrato e as duas faturas estão no ofin") : "baixar: " + (c ? c.miss.map((x) => x.k === "extrato" ? "extrato de " + K.mLabel(x.m) : "fatura que fecha em " + K.mLabel(x.m)).join(", ") : "extrato"), act: c && !c.complete ? P.btn("como", (e) => P.popover(ctx, e.currentTarget, P.pendingBox(ctx, {})), "ghost sm") : null },
          { done: !a.darkN, t: a.darkN ? K.pl(a.darkN, "gasto sem categoria", "gastos sem categoria") + " (" + K.moneyK(a.dark) + ")" : "todo gasto tem categoria", act: a.darkN ? P.btn("categorizar", () => ctx.openTx(a.uncategorizedTx[0].id), "sm") : null },
          { done: docs.length > 0 && docs.every((x) => x.r.ok), t: !docs.length ? "nenhum PDF deste mês ainda" : docs.some((x) => !x.r.ok) ? K.pl(docs.filter((x) => !x.r.ok).length, "documento não confere", "documentos não conferem") + " com o PDF" : "os PDFs do mês conferem", act: docs.some((x) => !x.r.ok) ? P.btn("abrir", () => ctx.openDoc(docs.find((x) => !x.r.ok).d.i), "ghost sm") : null },
          { done: wf.residual === 0, t: wf.residual === 0 ? "o mês fecha com o saldo do extrato" : wf.residual == null ? "sem extrato, não dá pra conferir o saldo" : "o mês não fecha com o saldo do extrato (diferença de " + K.money(wf.residual) + ")", act: null },
        ];
        const all = steps.every((s) => s.done);
        return h("div", { class: "d2-steps" }, steps.map((s) => h("div", { class: "d2-step " + (s.done ? "done" : "") }, h("span", { class: "d2-tick" }, s.done ? P.icon("check") : ""), h("span", { class: "grow" }, s.t), s.act)),
          h("div", { class: "o-row" }, closed ? [P.chip(K.S.caveat.has(m) ? "fechado com ressalva" : "fechado", "ok"), P.btn("reabrir", async () => { const r = await K.closeMonth(m, false); if (!r.ok) P.toast(ctx, r.why, "err"); }, "ghost sm", { disabled: K.S.lock })] : [P.btn(all ? "fechar o mês" : "fechar com ressalva", async () => { const r = await K.closeMonth(m, true, !all); r.ok ? P.toast(ctx, K.mLabel(m) + " fechado") : P.toast(ctx, r.why, "err"); }, all ? "" : "ghost", { disabled: K.S.lock })]));
      };
      const ledger = (main) => {
        const page = h("div", { class: "o-page" });
        main.append(page);
        const nF = ["q", "acc", "megas", "cats", "flows", "dark", "src"].filter((k) => (Array.isArray(st.F[k]) ? st.F[k].length : st.F[k])).length + (st.F.rule != null ? 1 : 0) + (st.F.internal ? 1 : 0) + (st.F.sweep ? 1 : 0);
        page.append(h("div", { class: "s-fwrap" + (st.fOpen ? " open" : "") }, P.btn("filtros" + (nF ? " (" + nF + ")" : ""), () => { st.fOpen = !st.fOpen; render(); }, "ghost sm s-ftoggle", { "aria-expanded": st.fOpen ? "true" : "false" }), P.filterBar(ctx, st.F, () => { st.cell = null; st.tx.page = 0; st.cur = 0; render(); }, { id: "s-f", flows: true, compare: false })));
        page.append(h("details", { class: "s-pivot", open: st.pivotOpen || null, on: { toggle: (e) => (st.pivotOpen = e.target.open) } }, h("summary", null, "tabela por grupo e mês (cartão pela data da compra) — clique num número"), pivot(ctx, st, st.F.preset === "mes" ? K.presetRange("12m", K.S.month) : st.F, (cell) => { st.cell = cell; st.tx.page = 0; st.cur = 0; render(); })));
        const F2 = st.cell ? Object.assign({}, st.F, { from: st.cell.m + "-01", to: K.monthEnd(st.cell.m), megas: [st.cell.r], comp: true }) : st.F;
        const txs = K.sortTx(K.filter(K.TX, F2), st.tx.sort, st.tx.dir);
        st.txs = txs;
        st.cur = Math.min(st.cur, Math.max(0, txs.length - 1));
        const per = 50, pages = Math.max(1, Math.ceil(txs.length / per));
        if (st.tx.page >= pages) st.tx.page = pages - 1;
        const pageRows = txs.slice(st.tx.page * per, st.tx.page * per + per);
        page.append(h("div", { class: "o-row" }, h("b", null, K.pl(txs.length, "lançamento") + (st.cell ? " · " + K.megaLabel(st.cell.r) + " em " + K.mLabel(st.cell.m) : "")), st.F.dark ? P.chip("só os sem categoria", "warn") : null, h("span", { class: "o-dim o-small" }, "j/k anda · c categoriza · x marca · e CSV"), h("span", { class: "grow" }), P.btn(st.csv ? "fechar CSV" : "copiar CSV", () => { st.csv = !st.csv; render(); }, "ghost sm")),
          st.csv ? P.csvBox(ctx, txs) : null,
          h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense" },
            P.txHead({ state: st.tx, rows: pageRows, select: true, onSort: () => { st.cur = 0; render(); }, onSel: render }),
            h("tbody", null, pageRows.length ? pageRows.map((t, i) => { const tr = P.txRow(ctx, t, { sel: st.tx.sel, onSel: render }); if (st.tx.page * per + i === st.cur) tr.classList.add("cursor"); return tr; }) : h("tr", null, h("td", { colspan: 7, class: "o-empty" }, "nada aqui com esses filtros"))))),
          h("div", { class: "o-pager" }, P.btn("← anterior", () => { st.tx.page = Math.max(0, st.tx.page - 1); render(); }, "ghost sm", { disabled: st.tx.page === 0 }), h("span", { class: "o-dim" }, "página " + (st.tx.page + 1) + " de " + pages), P.btn("próxima →", () => { st.tx.page = Math.min(pages - 1, st.tx.page + 1); render(); }, "ghost sm", { disabled: st.tx.page >= pages - 1 })),
          st.tx.sel.size ? P.bulkBar(ctx, st.tx.sel, render) : null);
      };
      const flow = (main) => {
        const page = h("div", { class: "o-page" });
        main.append(page);
        const sk = P.sankey(ctx, { state: st.sk, proposed: true, onLeaf: (mg, cc) => ctx.showTx({ preset: "custom", from: st.sk.from, to: st.sk.to, cats: [mg + "|" + cc] }), onFlow: (fl) => ctx.showTx({ preset: "custom", from: st.sk.from, to: st.sk.to, flows: fl, internal: true }) });
        if (!st.sk.from) { const r = K.presetRange("12m", K.S.month); sk.setRange(r.from, r.to); }
        const eq = h("div", { class: "d3-eq" });
        const drawEq = () => {
          eq.textContent = "";
          const rg = K.rangeAgg(st.sk.from, st.sk.to);
          const tile = (cls, l, v) => h("div", { class: "d3-t " + cls }, h("small", null, l), h("b", { class: "o-num" }, v));
          const op = (x) => h("span", { class: "d3-op" }, x);
          const invBack = rg.investLiq <= -0.5, loanBack = rg.emprestLiq <= -0.5;
          eq.append(tile("in", "entrou", K.moneyK(rg.entrouP + rg.rendP)), op("="), tile("out", "gastou (conta + fatura paga)", K.moneyK(rg.gastou)),
            op(invBack ? "−" : "+"), tile(invBack ? "in" : "inv", invBack ? "voltou dos investimentos" : "investiu", K.moneyK(Math.abs(rg.investLiq))),
            Math.abs(rg.emprestLiq) >= 1 ? [op(loanBack ? "−" : "+"), tile(loanBack ? "in" : "inv", loanBack ? "te devolveram" : "emprestou", K.moneyK(Math.abs(rg.emprestLiq)))] : null,
            op("+"), tile("sav", "saldo da conta variou", K.moneyK(rg.saldoVar, { sign: true })),
            Math.abs(rg.outrosInt) >= 1 ? h("span", { class: "d3-amb o-small" }, "outras movimentações entre contas: " + K.moneyK(rg.outrosInt)) : null);
        };
        drawEq();
        player = P.rangePlayer(ctx, { state: st.pst || (st.pst = { lo: Math.max(0, K.months().length - 12), hi: K.months().length - 1, playing: false, speed: 800, mode: "window", loop: true }), onRange: (f, t) => { sk.setRange(f, t); drawEq(); } });
        page.append(h("h2", { class: "o-h2" }, "fluxo em qualquer período"), eq, player, sk, h("h3", { class: "o-h3" }, "24 meses"), P.bars(ctx, K.months().slice(-24), { rate: true, stackInv: true, proposed: true, onMonth: (x) => ctx.goMonth(x) }));
      };
      render();
      const moveTo = (i) => { st.cur = Math.max(0, Math.min((st.txs || []).length - 1, i)); st.tx.page = Math.floor(st.cur / 50); render(); const r = root.querySelector(".cursor"); r && r.scrollIntoView({ block: "nearest" }); };
      const unk = P.keys(ctx, {
        "/": () => { const q = root.querySelector("#s-ask"); q && q.focus(); },
        Escape: () => { drawer.close(); if (st.ans) { st.ans = null; render(); } },
        j: () => { if (st.tab === "lanc") moveTo(st.cur + 1); else { const p = K.prevM(K.S.month); if (K.months().includes(p)) ctx.goMonth(p); } },
        k: () => { if (st.tab === "lanc") moveTo(st.cur - 1); else { const n = K.nextM(K.S.month); if (K.months().includes(n)) { K.S.month = n; st.env = null; K.emit("month"); } } },
        c: () => { if (st.tab === "lanc" && st.txs && st.txs[st.cur]) ctx.openTx(st.txs[st.cur].id); },
        x: () => { const t = st.tab === "lanc" && st.txs && st.txs[st.cur]; if (t) { st.tx.sel.has(t.id) ? st.tx.sel.delete(t.id) : st.tx.sel.add(t.id); render(); } },
        e: () => { if (st.tab === "lanc") { st.csv = !st.csv; render(); } },
        "g m": () => { st.tab = "mes"; K.emit("nav"); }, "g c": () => { st.tab = "caixa"; K.emit("nav"); }, "g l": () => { st.tab = "lanc"; K.emit("nav"); }, "g f": () => { st.tab = "fluxo"; K.emit("nav"); }, "g d": () => { st.tab = "docs"; st.doc = null; K.emit("nav"); }, "g r": () => { st.tab = "regras"; K.emit("nav"); },
      });
      const go = (f) => {
        const where = { mes: "aba mês: frase + equação (ⓘ em cada número)", onde: "mês → escada do saldo; fluxo → sankey com investido", plano: "mês → o plano + os pagamentos (editar metas)", confianca: "mês → chip de confiança, ⓘ, 'ainda vai mudar'; documentos → matriz", semdestino: "mês → pede sua atenção → categorizar; lançamentos em faxina", baixar: "caixa (primeiro cartão) e documentos → baixar agora", buscar: "barra de perguntas no topo (/), pivô em lançamentos, categorias do mês", conferir: "documentos → parede → um documento", regras: "aba regras ('só as com problema' a partir da caixa)", csv: "lançamentos → copiar CSV (tecla e)", visoes: "lançamentos → barra de filtros → visões salvas", atalhos: "/ pergunta · j/k mês (ou linha em lançamentos) · c x e · g m/c/l/f/d/r" };
        st.doc = null; st.env = null; st.ans = null;
        if (f === "mes" || f === "plano" || f === "confianca") st.tab = "mes";
        else if (f === "onde") { st.tab = "mes"; }
        else if (f === "semdestino") { st.tab = "lanc"; st.F = { preset: "tudo", dark: true }; st.cell = null; }
        else if (f === "baixar") st.tab = "caixa";
        else if (f === "buscar") { st.tab = "mes"; st.ans = ask("delivery 2025 vs 2026"); }
        else if (f === "conferir") { st.tab = "docs"; st.doc = (K.findings().recBad[0] || { d: { i: 0 } }).d.i; }
        else if (f === "regras") st.tab = "regras";
        else if (f === "csv") { st.tab = "lanc"; st.csv = true; }
        else if (f === "visoes") st.tab = "lanc";
        if (f === "plano") st.editPlan = true;
        render();
        return where[f] || where.mes;
      };
      return { render, go, teardown: () => { unk(); if (player) player.teardown(); } };
    },
  };

  function parseRoute(st) {
    const p = location.pathname.replace(/\/+$/, "") || "/", q = new URLSearchParams(location.search);
    st.doc = null; st.env = null;
    let mm;
    if ((mm = p.match(/^\/m\/(\d{4}-\d{2})$/))) { st.tab = "mes"; if (K.months().includes(mm[1])) K.S.month = mm[1]; }
    else if (p === "/caixa") st.tab = "caixa";
    else if (p === "/lancamentos") { st.tab = "lanc"; st.F = { preset: q.get("q") || q.get("dark") || q.get("rule") ? "tudo" : "mes" }; if (st.F.preset === "mes") Object.assign(st.F, K.presetRange("mes", K.S.month)); if (q.get("q")) st.F.q = q.get("q"); if (q.get("dark")) st.F.dark = true; if (q.get("rule")) st.F.rule = +q.get("rule"); }
    else if (p === "/fluxo") st.tab = "fluxo";
    else if ((mm = p.match(/^\/documentos\/(.+)$/))) { st.tab = "docs"; const d = K.DOCS.find((x) => x.id === decodeURIComponent(mm[1])); st.doc = d ? d.i : null; }
    else if (p === "/documentos") st.tab = "docs";
    else if (p === "/regras") { st.tab = "regras"; if (q.get("q")) st.rules.q = q.get("q"); }
    else st.tab = "mes";
  }
  function routeOf(st) {
    if (st.tab === "mes") return K.S.month ? "/m/" + K.S.month : "/";
    if (st.tab === "caixa") return "/caixa";
    if (st.tab === "lanc") return "/lancamentos";
    if (st.tab === "fluxo") return "/fluxo";
    if (st.tab === "docs") return st.doc != null && K.DOCS[st.doc] ? "/documentos/" + encodeURIComponent(K.DOCS[st.doc].id) : "/documentos";
    if (st.tab === "regras") return "/regras";
    return "/";
  }

  const root = document.getElementById("app");
  K.ready.then(() => {
    const ctx = { root, active: () => true };
    const inst = APP.build(root, ctx);
    const st = ctx.st;
    st.done = loadDone();
    parseRoute(st);
    inst.render();
    if (location.pathname.replace(/\/+$/, "") !== routeOf(st)) history.replaceState(null, "", routeOf(st) + (location.pathname === routeOf(st) ? location.search : ""));
    K.on(() => { inst.render(); const r = routeOf(st); if (r !== location.pathname) history.pushState(null, "", r); });
    const sync = () => { const r = routeOf(st); if (r !== location.pathname) history.pushState(null, "", r); };
    root.addEventListener("click", () => setTimeout(sync, 0));
    window.addEventListener("popstate", () => { parseRoute(st); inst.render(); });
    const t = document.querySelector("title");
    const retitle = () => { t.textContent = "ofin · " + ({ mes: K.S.month ? K.mLong(K.S.month) : "", caixa: "caixa", lanc: "lançamentos", fluxo: "fluxo", docs: "documentos", regras: "regras" }[st.tab] || ""); };
    retitle();
    K.on(retitle); root.addEventListener("click", () => setTimeout(retitle, 0));
  }).catch((e) => { root.textContent = ""; root.append(h("div", { class: "o-page" }, P.error(e.message))); });
})();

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
    for (const p of K.pending().filter((p) => !p.later)) add({ id: "pend:" + p.label, w: 9e6, sev: "warn", t: "baixar: " + p.label, b: p.why + " · " + p.where, acts: [["como baixar", (el) => P.popover(ctx, el, P.pendingBox(ctx, {})), "ghost", true]] });
    const months = m ? [m] : K.months().slice(-3);
    for (const mm of months) {
      const a = K.agg(mm);
      const own = K.txOfMonth(mm).filter((t) => t.flowP === "conta_sua_saida");
      if (own.length) { const v = -own.reduce((s, t) => s + t.a, 0); add({ id: "own:" + mm, w: v, sev: "acc", t: K.moneyK(v) + " foram pra 'conta sua' em " + K.mLabel(mm), b: own.length + " lançamento(s), hoje 'interno'. Era investimento (BTG/Binance)?", acts: [["sim, investimento", async () => { const r = await K.categorize(own.map((t) => t.id), { mode: "once", mega: "internal", category: "investimento", is_internal: true }); r.ok ? P.toast(ctx, "conta como investido") : P.toast(ctx, r.why, "err"); return r.ok; }, ""], ["não, foi gasto", () => ctx.openTx(own[0].id), "ghost", true]] }); }
      if (a.darkN) add({ id: "dark:" + mm, w: a.dark, sev: "warn", t: a.darkN + " gasto(s) sem destino em " + K.mLabel(mm) + " (" + K.moneyK(a.dark) + ")", b: a.uncategorizedTx.slice(0, 3).map((t) => t.ds + " " + K.moneyK(K.spendOf(t))).join(" · "), acts: [["dar destino", () => ctx.openTx(a.uncategorizedTx[0].id), "", true], ["ver todos", () => ctx.showTx(Object.assign(range(mm), { dark: true })), "ghost", true]] });
      if (a.voltou > 300) add({ id: "back:" + mm, w: a.voltou, sev: "info", t: K.moneyK(a.voltou) + " voltaram de cripto/corretora em " + K.mLabel(mm), b: "a regra da mão única diz que nada volta. Foi resgate pra gastar?", acts: [["ver", () => ctx.showTx(Object.assign(range(mm), { flows: ["voltou"], internal: true })), "ghost", true], ["ciente", null, "ghost"]] });
      const docBad = K.docStatus().filter((x) => !x.r.ok && ((x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === mm || (x.d.t === "fatura" && (x.d.y + "-" + String(x.d.mo).padStart(2, "0")) === K.nextM(mm))));
      for (const x of docBad) add({ id: "rec:" + x.d.i, w: 5e6, sev: "warn", t: (x.d.t === "extrato" ? "o extrato de " + K.mLabel(mm) : "a fatura que fechou em " + K.dLabel(x.d.s.posting_date)) + " não confere", b: x.r.bad.map((r) => r.label + ": dif. " + K.money(r.diff)).join(" · "), acts: [["conferir", () => ctx.openDoc(x.d.i), "", true]] });
    }
    const fd = K.findings(), own = fd.ownSalary.filter((t) => !m || t.d.startsWith(m));
    if (own.length) add({ id: "ownsal:" + (m || "*") + ":" + own.length, w: 7e6, sev: "info", t: own.length + " PIX seus contados como salário pela outra conta" + (m ? " em " + K.mLabel(m) : " (" + K.mLabel(own[0].d.slice(0, 7)) + " → " + K.mLabel(own[own.length - 1].d.slice(0, 7)) + ")"), b: "chegam perto do dia 15 e do fim do mês, entre R$ 1k e R$ 7k, em meses sem salário por TED. Somam " + K.moneyK(own.reduce((s, t) => s + t.a, 0)) + ". Confirme pra fixar, ou diga que não é salário.", acts: [["confirmar como salário", async () => { const r = await K.categorize(own.map((t) => t.id), { mode: "once", mega: "renda", category: "salario" }); r.ok ? P.toast(ctx, own.length + " confirmados como salário") : P.toast(ctx, r.why, "err"); return r.ok; }, ""], ["não são salário", async () => { const r = await K.categorize(own.map((t) => t.id), { mode: "once", mega: "internal", category: "transferencia_propria", is_internal: true }); r.ok ? P.toast(ctx, "voltam a contar como resgate") : P.toast(ctx, r.why, "err"); return r.ok; }, "ghost"]] });
    if (!m) {
      const rs = K.ruleStats();
      for (const d of rs.dups) add({ id: "dup:" + d.join(","), w: 1e5, sev: "info", t: "regras duplicadas: " + d.map((x) => "#" + x).join(" e "), b: "mesmo texto, mesma conta, mesmo sentido.", acts: [["apagar #" + d[d.length - 1], async () => { const r = await K.ruleOp("delete", d[d.length - 1]); r.ok ? P.toast(ctx, "apagada") : P.toast(ctx, r.why, "err"); return r.ok; }, ""]] });
      if (rs.shadowed.size) add({ id: "shadow", w: 9e4, sev: "info", t: rs.shadowed.size + " regras nunca vencem", b: "combinam com lançamentos, mas uma regra de prioridade menor ganha antes.", acts: [["ver regras", () => ctx.openRules("problemas"), "ghost", true]] });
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
    info.addEventListener("click", (e) => { e.stopPropagation(); P.popover(ctx, info, h("div", { class: "o-conflist" }, h("div", { class: "o-pop-h" }, "como é calculado"), h("div", { class: "o-small" }, formula), F ? P.btn("ver os " + K.filter(K.TX, F).length + " lançamentos", () => ctx.showTx(F), "ghost sm") : null)); });
    return k;
  }

  function paychecks(ctx, m) {
    const pl = K.S.plan;
    const pays = K.txOfMonth(m).filter((t) => (t.flowP === "salario" || t.flowP === "salario_conta_sua") && t.a > 1000);
    if (!pays.length) return h("p", { class: "o-small o-dim" }, "nenhum pagamento acima de R$ 1.000 reconhecido neste mês.");
    return h("div", { class: "s-pays" }, pays.map((t) => {
      const end = new Date(Date.parse(t.d) + 5 * 864e5).toISOString().slice(0, 10);
      const w = K.TX.filter((x) => x.d >= t.d && x.d <= end && x.id !== t.id);
      const inv = -w.filter((x) => ["cripto", "corretora", "conta_sua_saida"].includes(x.flowP)).reduce((s, x) => s + x.a, 0);
      const gasto = w.filter((x) => x.flow === "gasto").reduce((s, x) => s + K.spendOf(x), 0);
      const goal = (pl.cdb + pl.btc) / 2;
      return h("button", { type: "button", class: "s-pay", on: { click: () => ctx.openTx(t.id) } },
        h("span", { class: "o-num" }, "dia " + t.d.slice(8) + " ", h("b", { class: "pos" }, K.moneyK(t.a)), t.flowP === "salario_conta_sua" ? " ?" : ""),
        h("span", { class: "d4-split" }, h("i", { class: "inv", style: { flex: Math.max(0.01, inv) } }), h("i", { class: "out", style: { flex: Math.max(0.01, gasto) } }), h("i", { class: "rest", style: { flex: Math.max(0.01, t.a - inv - gasto) } })),
        h("span", { class: "o-small" }, "5 dias depois: ", h("b", { class: "acc" }, K.moneyK(inv) + " investido"), " · " + K.moneyK(gasto) + " gasto " + (inv >= goal * 0.9 ? "✓" : "· meta " + K.moneyK(goal))));
    }));
  }

  function envelopes(ctx, m, onOpen) {
    const a = K.agg(m), last24 = K.months().filter((x) => x <= m).slice(-24);
    const special = [
      { l: "sem destino", v: a.dark, ser: last24.map((x) => K.agg(x).dark), tone: "warn", n: a.darkN, act: () => ctx.showTx(Object.assign(range(m), { dark: true })) },
      { l: "enviado pra investir", v: a.investido, ser: last24.map((x) => K.agg(x).investido), tone: "acc", act: () => ctx.showTx(Object.assign(range(m), { flows: ["cripto", "corretora", "conta_sua_saida"], internal: true })) },
      { l: "voltou / resgatou", v: a.voltou + a.ambIn, ser: last24.map((x) => K.agg(x).voltou + K.agg(x).ambIn), tone: "pos", act: () => ctx.showTx({ preset: "tudo", flows: ["voltou", "conta_sua_entrada"], internal: true }) },
    ];
    const megas = Object.keys(K.agg("*").byMega).filter((x) => !K.DARK.includes(x)).sort((x, y) => (a.byMega[y] || 0) - (a.byMega[x] || 0));
    return h("div", { class: "d9-wall" },
      special.map((s) => h("button", { type: "button", class: "d9-env special " + s.tone, on: { click: s.act } }, h("div", { class: "d9-el" }, s.l, s.n ? P.chip(String(s.n), "warn") : null), h("div", { class: "o-num d9-ev" }, K.moneyK(s.v)), P.spark(s.ser, { w: 150, h: 30 }))),
      megas.map((mg) => {
        const ser = last24.map((x) => K.agg(x).byMega[mg] || 0), v = a.byMega[mg] || 0;
        const avg = ser.slice(-13, -1).reduce((s, x) => s + x, 0) / 12, bud = K.S.plan.budgets[mg], hot = avg > 50 && v > avg * 1.5;
        return h("button", { type: "button", class: "d9-env" + (hot ? " hot" : ""), on: { click: () => onOpen(mg) } },
          h("div", { class: "d9-el" }, K.megaLabel(mg), hot ? P.chip("1,5× a média", "warn") : null), h("div", { class: "o-num d9-ev" }, K.moneyK(v)), h("div", { class: "o-small o-dim" }, "média 12m " + K.moneyK(avg)),
          bud ? h("div", { class: "d9-bud" }, h("i", { class: v > bud ? "over" : "", style: { width: Math.min(100, (v / bud) * 100) + "%" } }), h("span", { class: "o-small" }, K.moneyK(v) + " de " + K.moneyK(bud))) : null, P.spark(ser, { w: 150, h: 30 }));
      }));
  }

  function envDetail(ctx, st, mg, m, back) {
    const ms = K.months().filter((x) => x <= m).slice(-24);
    const txs = K.TX.filter((t) => t.flow === "gasto" && t.m === mg && t.d.slice(0, 7) >= ms[0] && t.d.slice(0, 7) <= m);
    const merch = {}; for (const t of txs) { const k = K.catLabel(t.m, t.c); merch[k] = (merch[k] || 0) + K.spendOf(t); }
    const tot = txs.reduce((s, t) => s + K.spendOf(t), 0);
    const max = Math.max(1, ...ms.map((y) => K.agg(y).byMega[mg] || 0));
    const bud = h("input", { type: "number", step: 50, min: 0, value: K.S.plan.budgets[mg] || "", placeholder: "sem limite", "aria-label": "limite mensal", on: { change: async (e) => { const r = await K.saveBudget(mg, +e.target.value || null); r.ok ? P.toast(ctx, "limite salvo") : P.toast(ctx, r.why, "err"); } } });
    return h("div", { class: "s-env" },
      h("div", { class: "o-row" }, P.btn(h("span", null, P.icon("back"), " categorias"), back, "ghost sm"), h("h3", { class: "o-h3" }, K.megaLabel(mg)), h("label", { class: "o-inline o-small" }, "limite por mês ", bud)),
      h("div", { class: "d9-series" }, ms.map((x) => { const v = K.agg(x).byMega[mg] || 0; const c = K.monthCov(x); return h("button", { type: "button", class: "d9-col" + (x === m ? " cur" : "") + (c && c.card === "sem" ? " o-hatch" : ""), title: K.mLabel(x) + ": " + K.money(v), on: { click: () => { K.S.month = x; K.emit("month"); } } }, h("i", { style: { height: (v / max) * 100 + "%" } }), h("span", null, K.mLabel(x).slice(0, 1))); })),
      h("div", { class: "o-two" },
        h("section", null, h("h4", null, "o que mais pesa (24 meses)"), h("table", { class: "o-table dense" }, h("tbody", null, Object.entries(merch).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => h("tr", { class: "o-click", on: { click: () => ctx.showTx({ preset: "tudo", megas: [mg], q: k }) } }, h("td", null, k), h("td", { class: "o-r o-num" }, K.money(v))))))),
        h("section", null, h("h4", null, "custo do hábito"), h("p", { class: "o-small" }, "média de " + K.moneyK(tot / ms.length) + "/mês = " + K.moneyK((tot / ms.length) * 300) + " de patrimônio pra sustentar pra sempre (25×)."),
          h("h4", null, K.S.rules.filter((r) => r.mega === mg).length + " regras alimentam esta categoria"), h("div", { class: "o-small" }, K.S.rules.filter((r) => r.mega === mg).slice(0, 8).map((r) => h("div", null, h("code", null, r.pattern), " → " + K.catLabel(r.mega, r.category), " ", P.btn("abrir", () => ctx.openRule(r.id), "ghost sm")))))),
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
        sumRow("entrou", (m) => K.agg(m).entrouP + K.agg(m).rendP, "pos"), sumRow("investiu (líquido)", (m) => K.agg(m).investLiq, "acc"),
        rows.map((r) => h("tr", { class: K.DARK.includes(r) ? "d5-dark" : "" }, h("td", null, K.megaLabel(r)), ms.map((m) => { const v = K.agg(m).byMega[r] || 0; const on = st.cell && st.cell.m === m && st.cell.r === r; return h("td", { class: "o-r o-num d5-c" + (on ? " on" : ""), style: { "--a": (v / max).toFixed(3) }, tabindex: 0, on: { click: () => onCell(on ? null : { m, r }) } }, v ? K.moneyK(v).replace("R$ ", "") : ""); }), h("td", { class: "o-r o-num" }, K.moneyK(groups[r])))),
        sumRow("compras por categoria", (m) => K.agg(m).spend, "neg"), sumRow("gastou (conta + fatura paga)", (m) => K.agg(m).gastou, "neg"), sumRow("guardou", (m) => K.agg(m).guardou, ""))));
  }

  function makeAsk(ctx) {
    const parseM = (s) => { const mm = s.match(/(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*\/?\s*(\d{4})/i); if (!mm) return null; const i = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"].indexOf(mm[1].toLowerCase().slice(0, 3)); return mm[2] + "-" + String(i + 1).padStart(2, "0"); };
    return (q) => {
      const s = K.norm(q.trim()), pm = parseM(s), m = pm || K.S.month;
      const years = (s.match(/\b20\d\d\b/g) || []).filter((y) => !pm || !s.includes("/" + y));
      if (/fechou|como foi/.test(s)) return { go: () => ctx.goMonth(m), title: "abrindo " + K.mLong(m) };
      if (/baixar/.test(s)) return { title: "o que baixar", body: () => P.pendingBox(ctx, {}) };
      if (/sem destino|faxina|categorizar/.test(s)) return { go: () => ctx.showTx({ preset: "tudo", dark: true }), title: "sem destino" };
      if (/confiar|confianca/.test(s)) return { title: "posso confiar em " + K.mLabel(m) + "?", body: () => h("div", null, P.confChip(m, ctx), P.confList(K.confidence(m), ctx)) };
      if (/cripto|bitcoin|btc|binance/.test(s)) { const ys = years.length ? years : [...new Set(K.months().map((x) => x.slice(0, 4)))]; return { title: "cripto por ano", body: () => h("table", { class: "o-table dense" }, h("thead", null, h("tr", null, h("th", null, "ano"), h("th", { class: "o-r" }, "enviado"), h("th", { class: "o-r" }, "voltou"))), h("tbody", null, ys.map((y) => { const ms = K.months().filter((x) => x.startsWith(y)); return h("tr", null, h("td", null, y), h("td", { class: "o-r o-num acc" }, K.money(ms.reduce((a, x) => a + K.agg(x).cripto, 0))), h("td", { class: "o-r o-num pos" }, K.money(ms.reduce((a, x) => a + K.agg(x).voltou, 0)))); }))) }; }
      if (/^regra/.test(s)) return { go: () => ctx.openRules(s.replace(/^regra\s*/, "")), title: "regras" };
      if (/conferir/.test(s)) { const d = K.coverage().ex.get(m); return { go: () => d && ctx.openDoc(d.i), title: "conferir " + K.mLabel(m) }; }
      const term = s.replace(/\b20\d\d\b/g, "").replace(/\bvs\.?\b|\bem\b|\bx\b|maior gasto|maiores/g, "").trim();
      if (/maior gasto|maiores/.test(s)) return { go: () => ctx.showTx(Object.assign(range(m), { flows: ["gasto"], sort: "valor" })), title: "maiores gastos" };
      if (term) {
        const ys = years.length ? years : [...new Set(K.months().map((x) => x.slice(0, 4)))].slice(-2);
        const hit = (t) => t.flow === "gasto" && (t.dn.includes(term) || K.norm(K.catLabel(t.m, t.c)).includes(term) || K.norm(K.megaLabel(t.m)).includes(term));
        const per = ys.map((y) => { const txs = K.TX.filter((t) => t.d.startsWith(y) && hit(t)); return { y, v: txs.reduce((a, t) => a + K.spendOf(t), 0), n: txs.length, ms: Array.from({ length: 12 }, (_, i) => txs.filter((t) => +t.d.slice(5, 7) === i + 1).reduce((a, t) => a + K.spendOf(t), 0)) }; });
        if (per.some((p) => p.n)) return { title: "“" + term + "” " + ys.join(" vs "), body: () => h("div", { class: "o-row" }, per.map((p) => h("div", null, h("b", null, p.y), h("div", { class: "o-num" }, K.money(p.v)), h("div", { class: "o-dim o-small" }, p.n + " lançamentos"), P.spark(p.ms, { w: 150, h: 32 }))), P.btn("ver lançamentos", () => ctx.showTx({ preset: "tudo", q: term }), "ghost sm"), h("div", { class: "o-dim o-small" }, "antes de abr/2025 o cartão não aparece")) };
      }
      return { title: "não entendi", body: () => h("div", { class: "o-small" }, "tente: delivery 2025 vs 2026 · cripto 2025 · maior gasto em jul/2026 · posso confiar em ago/2024 · o que baixar · sem destino · regra uber · conferir out/2026 · como fechou set/2025") };
    };
  }


  const APP = {
    build(root, ctx) {
      const st = { tab: "mes", sub: "cat", env: null, F: { preset: "mes" }, tx: { page: 0, sel: new Set(), sort: "data", dir: "desc" }, rules: {}, docs: {}, doc: null, done: new Set(), cell: null, cur: 0, day: null, sk: { open: new Set() }, pst: null, editPlan: false, ans: null, pivotOpen: true };
      const drawer = P.drawer(ctx);
      const ask = makeAsk(ctx);
      let player = null;
      ctx.openTx = (id) => drawer.open(id);
      ctx.openDoc = (i) => { st.tab = "docs"; st.doc = i; render(); };
      ctx.openRule = (id) => { st.tab = "regras"; st.rules.q = (K.S.rules.find((r) => r.id === id) || {}).pattern || ""; st.rules.show = "todas"; render(); };
      ctx.openRules = (q) => { st.tab = "regras"; if (q === "problemas") st.rules.show = "problemas"; else st.rules.q = q || ""; render(); };
      ctx.showTx = (f) => { st.tab = "lanc"; st.F = Object.assign({ preset: "tudo" }, f); st.cell = null; st.tx.page = 0; st.cur = 0; if (f.sort) { st.tx.sort = f.sort; st.tx.dir = "desc"; } render(); };
      ctx.goMonth = (m) => { K.S.month = m; st.tab = "mes"; st.env = null; st.doc = null; K.emit("month"); };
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
        if (st.tab === "mes") month(main);
        else if (st.tab === "caixa") { const it = inbox(ctx, st, null); main.append(h("div", { class: "o-page" }, h("h2", { class: "o-h2" }, it.length ? it.length + " coisas pedem você" : "em dia"), it.length ? inboxList(ctx, st, it, render) : h("p", null, "nada pedindo decisão."), K.S.log.length ? h("details", { class: "d10-log" }, h("summary", null, "decidido nesta sessão (" + K.S.log.length + ")"), K.S.log.slice(0, 20).map((l) => h("div", { class: "o-small" }, l.t))) : null)); }
        else if (st.tab === "lanc") ledger(main);
        else if (st.tab === "fluxo") flow(main);
        else if (st.tab === "docs") main.append(h("div", { class: "o-page" }, st.doc != null ? P.docDetail(ctx, st.doc, { back: () => { st.doc = null; render(); } }) : [
          h("div", { class: "d6-grid" }, h("section", { class: "o-panel" }, h("h3", { class: "o-h3" }, "cobertura: cada mês precisa de 3 PDFs"), P.coverageMatrix(ctx, { onMonth: (m) => ctx.goMonth(m) })), h("section", { class: "o-panel" }, P.pendingBox(ctx, {}))),
          h("section", { class: "o-panel" }, h("h3", { class: "o-h3" }, "os " + K.DOCS.length + " documentos conferem com o próprio PDF?"), h("div", { class: "d6-wall" }, K.docStatus().map(({ d, r }) => h("button", { type: "button", class: "d6-doc " + (r.ok ? "ok" : "bad") + " " + d.t, title: d.fn + (r.ok ? ": confere" : ": não confere"), on: { click: () => ctx.openDoc(d.i) } }, d.t === "extrato" ? "E" : "F")))),
          P.docList(ctx, { state: st.docs })]));
        else if (st.tab === "regras") main.append(h("div", { class: "o-page" }, h("h2", { class: "o-h2" }, "regras"), P.ruleEditor(ctx, { state: st.rules })));
      };
      const month = (main) => {
        const m = K.S.month, F = A.fechou(m), a = F.a, c = K.monthCov(m), closed = K.S.closed.has(m), prev = K.agg(K.prevM(m));
        const ms = K.months().slice().reverse();
        const rail = h("aside", { class: "d2-rail" }, h("div", { class: "o-flabel" }, "mês · guardou"), ms.map((x) => {
          const cx = K.monthCov(x), ax = K.agg(x), s = K.S.closed.has(x) ? "fechado" : cx && cx.complete ? "pronto" : cx && cx.card === "sem" ? "sem cartão" : "aberto";
          return h("button", { type: "button", class: "d2-m" + (x === m ? " on" : "") + " " + s.replace(" ", "-"), on: { click: () => ctx.goMonth(x) } }, h("span", { class: "d2-ml" }, K.mLabel(x)), h("span", { class: "o-num d2-mv " + (ax.sobrouP >= 0 ? "pos" : "neg") }, K.moneyK(ax.sobrouP)), h("span", { class: "d2-ms" }, s));
        }));
        const sheet = h("div", { class: "d2-main" });
        main.append(h("div", { class: "d2-body" }, rail, sheet));
        const r0 = range(m);
        const d = (cur, p, inv) => p ? h("span", { class: "o-delta " + ((cur >= p) !== !!inv ? "up" : "down") }, (cur >= p ? "▲" : "▼") + " " + K.moneyK(Math.abs(cur - p)) + " vs " + K.mLabel(K.prevM(m)).slice(0, 3)) : null;
        const att = inbox(ctx, st, m);
        sheet.append(
          h("section", { class: "s-strip" }, P.balanceLine(ctx, { from: K.months().slice(-24)[0] + "-01", floor: K.S.plan.floor, w: 1000, h: 110, events: K.events().filter((e) => e.k === "investido" || e.k === "voltou" || e.k === "salario"), onEvent: (e) => ctx.goMonth(e.d.slice(0, 7)), onPick: (mm) => K.months().includes(mm) && ctx.goMonth(mm) }), h("div", { class: "o-small o-dim" }, "saldo Itaú dia a dia, 24 meses" + (K.S.plan.floor ? " · tracejado: piso de " + K.moneyK(K.S.plan.floor) : "") + " · pontos: salário, envios e voltas · clique pra ir ao mês")),
          h("div", { class: "d2-sheethead" }, h("div", null, h("div", { class: "o-eyebrow" }, "folha do mês"), h("h1", { class: "o-h1" }, K.mLong(m))), h("div", { class: "o-row" }, closed ? P.chip(K.S.caveat.has(m) ? "fechado com ressalva" : "fechado", "ok") : c && c.complete ? P.chip("pronto pra fechar", "ok") : P.chip("aberto", "warn"), P.confChip(m, ctx))),
          (() => { const inv = a.investLiq, sv = a.saldoVar; const txt = (a.noIncome ? "quase nada entrou nesta conta (a renda caiu em outro banco); gastou " + K.moneyK(a.gastou) + " do saldo" : F.sob >= 0 ? "guardou " + K.moneyK(F.sob) + " (" + K.pct(F.sob / F.inc) + " do que entrou)" : "gastou " + K.moneyK(-F.sob) + " a mais do que entrou") + (F.avg != null && !a.noIncome ? (F.sob >= F.avg ? ", acima" : ", abaixo") + " da média de 12 meses (" + K.moneyK(F.avg) + ")" : "") + "; " + (inv > 0 ? "investiu " + K.moneyK(inv) : inv < 0 ? "resgatou " + K.moneyK(-inv) : "não investiu nada") + ", e o saldo da conta " + (sv >= 0 ? "subiu " : "caiu ") + K.moneyK(Math.abs(sv)) + "."; const noEx = c && c.miss.some((x) => x.k === "extrato"); return h("p", { class: "d2-verdict " + (F.good ? "good" : "bad") }, txt, noEx ? h("span", { class: "d2-warn" }, " O extrato deste mês ainda não chegou: estes números vão mudar.") : null); })(),
          h("div", { class: "s-eq" },
            kpiF(ctx, "entrou", K.money(F.inc), "pos", a.salaryOwn ? "inclui " + K.moneyK(a.salaryOwn) + " de salário pela outra conta" : d(F.inc, prev.entrouP + prev.rendP), "salário, outras entradas e rendimento do CDB que caíram na conta. Não conta o vai-e-vem automático do CDB nem dinheiro voltando de cripto, corretora ou conta sua (isso abate de 'investiu')." + (a.salaryOwn ? " PIX seus perto do dia 15 ou do fim do mês, entre R$ 1k e R$ 7k, num mês sem salário por TED, contam como salário: " + K.money(a.salaryOwn) + "." : ""), Object.assign({}, r0, { flows: ["salario", "salario_conta_sua", "renda_outra", "rendimento"], internal: true })),
            h("span", { class: "d3-op" }, "="),
            kpiF(ctx, "gastou", K.money(a.gastou), "neg", "conta " + K.moneyK(a.gastoConta) + " + fatura paga " + K.moneyK(a.faturaPaga), "o que saiu da conta pra gastar: débitos da conta (sem interno e sem CDB) + a fatura do cartão paga neste mês (" + K.money(a.faturaPaga) + "). As compras feitas no cartão neste mês (" + K.money(a.card) + " até agora) entram quando a fatura delas for paga; o detalhe por categoria fica em 'categorias'.", Object.assign({}, r0, { flows: ["gasto", "fatura_paga"], internal: true, acc: ["conta"] })),
            h("span", { class: "d3-op" }, "+"),
            kpiF(ctx, "investiu", K.money(a.investLiq), "acc", a.voltou + a.ambIn ? "enviou " + K.moneyK(a.investido) + " · voltou " + K.moneyK(a.voltou + a.ambIn) : "nada voltou", "o que saiu pra cripto (latam, aibr, gowd, pagali, bifinity), corretora (TED, fundo) e contas suas, menos o que voltou de lá.", Object.assign({}, r0, { flows: ["cripto", "corretora", "conta_sua_saida", "voltou", "conta_sua_entrada"], internal: true })),
            h("span", { class: "d3-op" }, "+"),
            (() => { const b = K.balance(m); const ok = b && b.open != null ? Math.abs(b.close - b.open - a.saldoVar) < 0.01 : null; return kpiF(ctx, "saldo da conta", K.money(a.saldoVar, { sign: true }), a.saldoVar >= 0 ? "pos" : "neg", b ? K.moneyK(b.open) + " → " + K.moneyK(b.close) + (ok ? " ✓ bate com o extrato" : ok === false ? " ✗ não bate" : "") : "sem extrato", "entrou − gastou − investiu" + (Math.abs(a.outrosInt) >= 0.01 ? " + outros internos (" + K.money(a.outrosInt) + ")" : "") + " = variação do saldo da conta Itaú (conta + CDB automático). Confere com o saldo inicial e final que o extrato imprime.", null); })()),
          a.ambIn > 0 ? h("div", { class: "o-alert warn" }, K.money(a.ambIn) + " voltaram de conta sua e estão abatendo de 'investiu'. ", h("b", null, "era resgate ou salário?"), " ", P.btn("é salário", async () => { const r = await K.categorize(K.txOfMonth(m).filter((t) => t.flowP === "conta_sua_entrada").map((t) => t.id), { mode: "once", mega: "renda", category: "salario" }); r.ok ? P.toast(ctx, "marcado como salário") : P.toast(ctx, r.why, "err"); }, "sm", { disabled: K.S.lock }), " ", P.btn("é resgate", () => P.toast(ctx, "fica como resgate"), "ghost sm")) : null,
          (() => { const early = K.txOfMonth(m).filter((t) => t.m === "moradia" && t.cm !== m), prior = K.txOfComp(m).filter((t) => t.m === "moradia" && !t.d.startsWith(m)); if (!early.length && !prior.length) return null; return h("div", { class: "o-alert" }, early.map((t) => "o aluguel de " + K.mLabel(t.cm) + " (" + K.moneyK(-t.a) + ") foi pago adiantado em " + K.dShort(t.d) + ": sai do saldo deste mês, mas conta em moradia de " + K.mLabel(t.cm) + ". ").join(""), prior.map((t) => "o aluguel deste mês foi pago em " + K.dLabel(t.d) + ", no mês anterior: conta aqui em moradia, mas saiu do saldo de " + K.mLabel(t.d.slice(0, 7)) + ".").join(" ")); })(),
          a.salaryOwn > 0 ? h("div", { class: "o-alert" }, "contei " + K.money(a.salaryOwn) + " de PIX seus como salário pela outra conta (dia 15/fim do mês, sem TED de salário). ", P.btn("não é salário", async () => { const r = await K.categorize(K.txOfMonth(m).filter((t) => t.flowP === "salario_conta_sua").map((t) => t.id), { mode: "once", mega: "internal", category: "transferencia_propria", is_internal: true }); r.ok ? P.toast(ctx, "volta a contar como resgate") : P.toast(ctx, r.why, "err"); }, "ghost sm", { disabled: K.S.lock })) : null,
          att.length ? h("section", { class: "s-att" }, h("div", { class: "o-row" }, h("h3", { class: "o-h3" }, "pede sua atenção"), h("span", { class: "grow" }), att.length > 3 ? P.btn("ver as " + att.length, () => { st.tab = "caixa"; render(); }, "ghost sm") : null), inboxList(ctx, st, att, render, 3)) : null,
          h("div", { class: "d2-grid" },
            h("section", { class: "o-panel" }, h("h3", { class: "o-h3" }, "pra onde foi o dinheiro da conta"), P.waterfall(ctx, m, { onStep: (k) => ctx.showTx(Object.assign({}, r0, { flows: [k], internal: true, acc: ["conta"] })) }), h("div", { class: "o-dim o-small" }, "fatura paga na conta: " + K.money(a.faturaPaga) + " · compras no cartão com data deste mês: " + K.money(a.card))),
            h("section", { class: "o-panel" }, h("div", { class: "o-row" }, h("h3", { class: "o-h3" }, "o plano"), h("span", { class: "grow" }), P.btn(st.editPlan ? "pronto" : "editar metas", () => { st.editPlan = !st.editPlan; render(); }, "ghost sm")), st.editPlan ? P.planSettings(ctx) : null, P.planBox(ctx, m), h("h4", null, "os pagamentos"), paychecks(ctx, m))),
          h("section", { class: "o-panel d2-close" }, h("h3", { class: "o-h3" }, "fechar " + K.mLabel(m)), checklist(m)),
          tabs([["cat", "categorias"], ["lanc", "lançamentos do mês", K.txOfMonth(m).length], ["dias", "dias"], ["docs", "documentos do mês"]], st.sub, (k) => { st.sub = k; st.env = null; render(); }),
          st.sub === "cat" && c && c.card !== "ok" ? h("div", { class: "o-small o-dim" }, "categorias pela data da compra; " + K.covReason(c) + ".") : null,
          st.sub === "cat" ? (st.env ? envDetail(ctx, st, st.env, m, () => { st.env = null; render(); }) : envelopes(ctx, m, (mg) => { st.env = mg; render(); })) :
            st.sub === "lanc" ? P.txTable(ctx, K.filter(K.txOfMonth(m), { internal: true }), { state: st.mtx || (st.mtx = { page: 0, sel: new Set(), sort: "valor", dir: "desc" }), select: true, pageSize: 30, showCount: true }) :
              st.sub === "dias" ? h("div", { class: "o-two" }, P.heatmap(ctx, m, { day: st.day, onDay: (dd) => { st.day = dd; render(); } }), st.day ? h("div", null, h("h4", null, K.dLabel(st.day)), P.txTable(ctx, K.TX.filter((t) => t.d === st.day && !t.sw), { pageSize: 20, noSrc: true, empty: "nada neste dia" })) : h("p", { class: "o-dim o-small" }, "clique num dia")) :
                h("div", null, K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === m || (x.d.t === "fatura" && k === K.nextM(m)); }).map((x) => h("button", { type: "button", class: "d2-doc", on: { click: () => ctx.openDoc(x.d.i) } }, x.d.t === "extrato" ? "extrato " + K.mLabel(m) : "fatura que fecha " + K.dLabel(x.d.s.posting_date), " ", x.r.ok ? P.chip("confere", "ok") : P.chip("não confere", "warn")))));
      };
      const checklist = (m) => {
        const c = K.monthCov(m), a = K.agg(m), closed = K.S.closed.has(m), wf = K.waterfall(m);
        const docs = K.docStatus().filter((x) => { const k = x.d.y + "-" + String(x.d.mo).padStart(2, "0"); return k === m || (x.d.t === "fatura" && k === K.nextM(m)); });
        const steps = [
          { done: c && c.complete, t: c && c.complete ? "extrato e as duas faturas estão no ofin" : "baixar: " + (c ? c.miss.map((x) => x.k === "extrato" ? "extrato de " + K.mLabel(x.m) : "fatura que fecha em " + K.mLabel(x.m)).join(", ") : "extrato"), act: c && !c.complete ? P.btn("como", (e) => P.popover(ctx, e.currentTarget, P.pendingBox(ctx, {})), "ghost sm") : null },
          { done: !a.darkN, t: a.darkN ? a.darkN + " gastos sem destino (" + K.moneyK(a.dark) + ")" : "todo gasto tem destino", act: a.darkN ? P.btn("dar destino", () => ctx.openTx(a.uncategorizedTx[0].id), "sm") : null },
          { done: docs.length && docs.every((x) => x.r.ok), t: docs.some((x) => !x.r.ok) ? docs.filter((x) => !x.r.ok).length + " documento(s) não conferem com o PDF" : "documentos conferem", act: docs.some((x) => !x.r.ok) ? P.btn("abrir", () => ctx.openDoc(docs.find((x) => !x.r.ok).d.i), "ghost sm") : null },
          { done: wf.residual === 0, t: wf.residual === 0 ? "a escada fecha com o saldo do banco" : "a escada não fecha com o saldo", act: null },
        ];
        const all = steps.every((s) => s.done);
        return h("div", { class: "d2-steps" }, steps.map((s) => h("div", { class: "d2-step " + (s.done ? "done" : "") }, h("span", { class: "d2-tick" }, s.done ? P.icon("check") : ""), h("span", { class: "grow" }, s.t), s.act)),
          h("div", { class: "o-row" }, closed ? [P.chip(K.S.caveat.has(m) ? "fechado com ressalva" : "fechado", "ok"), P.btn("reabrir", async () => { const r = await K.closeMonth(m, false); if (!r.ok) P.toast(ctx, r.why, "err"); }, "ghost sm", { disabled: K.S.lock })] : [P.btn(all ? "fechar o mês" : "fechar com ressalva", async () => { const r = await K.closeMonth(m, true, !all); r.ok ? P.toast(ctx, K.mLabel(m) + " fechado") : P.toast(ctx, r.why, "err"); }, all ? "" : "ghost", { disabled: K.S.lock })]));
      };
      const ledger = (main) => {
        const page = h("div", { class: "o-page" });
        main.append(page);
        page.append(P.filterBar(ctx, st.F, () => { st.cell = null; st.tx.page = 0; st.cur = 0; render(); }, { id: "s-f", flows: true, compare: false }));
        page.append(h("details", { class: "s-pivot", open: st.pivotOpen || null, on: { toggle: (e) => (st.pivotOpen = e.target.open) } }, h("summary", null, "pivô grupo × mês, compras pela data (clique numa célula pra filtrar)"), pivot(ctx, st, st.F.preset === "mes" ? K.presetRange("12m", K.S.month) : st.F, (cell) => { st.cell = cell; st.tx.page = 0; st.cur = 0; render(); })));
        const F2 = st.cell ? Object.assign({}, st.F, { from: st.cell.m + "-01", to: K.monthEnd(st.cell.m), megas: [st.cell.r] }) : st.F;
        const txs = K.sortTx(K.filter(K.TX, F2), st.tx.sort, st.tx.dir);
        st.txs = txs;
        st.cur = Math.min(st.cur, Math.max(0, txs.length - 1));
        const per = 50, pageRows = txs.slice(st.tx.page * per, st.tx.page * per + per);
        page.append(h("div", { class: "o-row" }, h("b", null, K.int(txs.length) + " lançamentos" + (st.cell ? " · " + K.megaLabel(st.cell.r) + " em " + K.mLabel(st.cell.m) : "")), st.F.dark ? P.chip("faxina: só os sem destino", "warn") : null, h("span", { class: "o-dim o-small" }, "j/k anda · c categoriza · x marca · e CSV"), h("span", { class: "grow" }), P.btn(st.csv ? "fechar CSV" : "copiar CSV", () => { st.csv = !st.csv; render(); }, "ghost sm")),
          st.csv ? P.csvBox(ctx, txs) : null,
          h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense" }, h("tbody", null, pageRows.map((t, i) => { const tr = P.txRow(ctx, t, { sel: st.tx.sel, onSel: render }); if (st.tx.page * per + i === st.cur) tr.classList.add("cursor"); return tr; })))),
          h("div", { class: "o-pager" }, P.btn("← anterior", () => { st.tx.page = Math.max(0, st.tx.page - 1); render(); }, "ghost sm"), h("span", { class: "o-dim" }, "página " + (st.tx.page + 1) + " de " + Math.max(1, Math.ceil(txs.length / per))), P.btn("próxima →", () => { st.tx.page = Math.min(Math.max(0, Math.ceil(txs.length / per) - 1), st.tx.page + 1); render(); }, "ghost sm")),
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
          eq.append(h("div", { class: "d3-t in" }, h("small", null, "entrou"), h("b", { class: "o-num" }, K.moneyK(rg.entrouP + rg.rendP))), h("span", { class: "d3-op" }, "="), h("div", { class: "d3-t out" }, h("small", null, "gastou (conta + fatura paga)"), h("b", { class: "o-num" }, K.moneyK(rg.gastou))), h("span", { class: "d3-op" }, "+"), h("div", { class: "d3-t inv" }, h("small", null, "investiu (líquido)"), h("b", { class: "o-num" }, K.moneyK(rg.investLiq))), h("span", { class: "d3-op" }, "+"), h("div", { class: "d3-t sav" }, h("small", null, "saldo da conta variou"), h("b", { class: "o-num" }, K.moneyK(rg.saldoVar, { sign: true }))), Math.abs(rg.outrosInt) >= 1 ? h("span", { class: "d3-amb o-small" }, "outros internos: " + K.moneyK(rg.outrosInt)) : null);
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
        j: () => { if (st.tab === "lanc") moveTo(st.cur + 1); else { K.S.month = K.prevM(K.S.month); st.env = null; K.emit("month"); } },
        k: () => { if (st.tab === "lanc") moveTo(st.cur - 1); else { const n = K.nextM(K.S.month); if (K.months().includes(n)) { K.S.month = n; st.env = null; K.emit("month"); } } },
        c: () => { if (st.tab === "lanc" && st.txs && st.txs[st.cur]) ctx.openTx(st.txs[st.cur].id); },
        x: () => { const t = st.tab === "lanc" && st.txs && st.txs[st.cur]; if (t) { st.tx.sel.has(t.id) ? st.tx.sel.delete(t.id) : st.tx.sel.add(t.id); render(); } },
        e: () => { if (st.tab === "lanc") { st.csv = !st.csv; render(); } },
        "g m": () => { st.tab = "mes"; render(); }, "g c": () => { st.tab = "caixa"; render(); }, "g l": () => { st.tab = "lanc"; render(); }, "g f": () => { st.tab = "fluxo"; render(); }, "g d": () => { st.tab = "docs"; st.doc = null; render(); }, "g r": () => { st.tab = "regras"; render(); },
      });
      const go = (f) => {
        const where = { mes: "aba mês: frase + equação (ⓘ em cada número)", onde: "mês → escada do saldo; fluxo → sankey com investido", plano: "mês → o plano + os pagamentos (editar metas)", confianca: "mês → chip de confiança, ⓘ, 'ainda vai mudar'; documentos → matriz", semdestino: "mês → pede sua atenção → dar destino; lançamentos em faxina", baixar: "caixa (primeiro cartão) e documentos → baixar agora", buscar: "barra de perguntas no topo (/), pivô em lançamentos, categorias do mês", conferir: "documentos → parede → um documento", regras: "aba regras ('só as com problema' a partir da caixa)", csv: "lançamentos → copiar CSV (tecla e)", visoes: "lançamentos → barra de filtros → visões salvas", atalhos: "/ pergunta · j/k mês (ou linha em lançamentos) · c x e · g m/c/l/f/d/r" };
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
    if (st.tab === "mes") return "/m/" + K.S.month;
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
    const retitle = () => { t.textContent = "ofin · " + ({ mes: K.mLong(K.S.month), caixa: "caixa", lanc: "lançamentos", fluxo: "fluxo", docs: "documentos", regras: "regras" }[st.tab] || ""); };
    retitle();
    K.on(retitle); root.addEventListener("click", () => setTimeout(retitle, 0));
  }).catch((e) => { root.textContent = ""; root.append(h("div", { class: "o-page" }, P.error(e.message))); });
})();

(function () {
  "use strict";
  const P = (window.P = {});
  const nativeAppend = Element.prototype.append;
  Element.prototype.append = function (...kids) { return nativeAppend.apply(this, kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false)); };
  const K = window.K;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k === "on") for (const e in v) el.addEventListener(e, v[e]);
      else if (k === "html") el.innerHTML = v;
      else if (k in el && k !== "list" && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  P.h = h;
  const S = (tag, attrs, ...kids) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v === null || v === undefined) continue; if (k === "on") for (const e in v) el.addEventListener(e, v[e]); else el.setAttribute(k, v); }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  };
  P.S = S;

  P.money = (v, opt) => h("span", { class: "o-num " + (opt && opt.tone ? opt.tone : v > 0 ? "pos" : v < 0 ? "neg" : "") }, (opt && opt.k ? K.moneyK : K.money)(v, opt));
  P.chip = (t, tone, title) => h("span", { class: "o-chip " + (tone || ""), title: title || null }, t);
  P.btn = (label, on, cls, attrs) => h("button", Object.assign({ type: "button", class: "o-btn " + (cls || ""), on: { click: on } }, attrs || {}), label);
  P.icon = (name) => {
    const paths = {
      x: "M6 6l12 12M18 6L6 18", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 100 6 3 3 0 000-6z",
      eyeoff: "M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a18 18 0 01-3.3 4M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.2",
      search: "M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4", chev: "M9 6l6 6-6 6", back: "M15 6l-6 6 6 6", check: "M5 12l5 5 9-10",
      warn: "M12 3l10 18H2L12 3zm0 7v5m0 3v.5", dl: "M12 4v11m-5-5l5 5 5-5M5 20h14", copy: "M8 8h11v11H8zM5 16V5h11",
      play: "M7 5l12 7-12 7z", pause: "M7 5h4v14H7zm6 0h4v14h-4z", prev: "M18 6l-8 6 8 6zM6 6v12", next: "M6 6l8 6-8 6zM18 6v12",
      menu: "M4 7h16M4 12h16M4 17h16", lock: "M7 11V8a5 5 0 0110 0v3M5 11h14v10H5z", plus: "M12 5v14M5 12h14",
    };
    const s = S("svg", { viewBox: "0 0 24 24", width: 16, height: 16, class: "o-ico", "aria-hidden": "true" });
    s.append(S("path", { d: paths[name] || "", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    return s;
  };

  P.kpi = (o) => {
    const el = h(o.onClick ? "button" : "div", { type: o.onClick ? "button" : null, class: "o-kpi " + (o.cls || ""), on: o.onClick ? { click: o.onClick } : null },
      h("div", { class: "o-kpi-l" }, o.label, o.badge || null),
      h("div", { class: "o-kpi-v o-num " + (o.tone || "") }, o.value),
      o.sub ? h("div", { class: "o-kpi-s" }, o.sub) : null);
    return el;
  };

  P.confChip = (m, ctx) => {
    const c = K.confidence(m);
    const tone = c.level === "alta" ? "ok" : c.level === "média" ? "warn" : "err";
    const chip = h("button", { type: "button", class: "o-chip o-conf " + tone, title: "confiança " + c.level }, "confiança " + c.level);
    chip.addEventListener("click", (e) => { e.stopPropagation(); P.popover(ctx, chip, P.confList(c, ctx)); });
    return chip;
  };
  P.confList = (c, ctx) => h("div", { class: "o-conflist" },
    h("div", { class: "o-pop-h" }, "o que pesa neste número"),
    c.issues.length ? c.issues.map((i) => h("div", { class: "o-issue " + i.sev }, h("span", { class: "o-dot " + i.sev }), h("span", null, i.t))) : h("div", { class: "o-issue ok" }, h("span", { class: "o-dot ok" }), "extrato, as duas faturas e o saldo do mês conferem"));

  P.popover = (ctx, anchor, content) => {
    const root = ctx.root;
    root.querySelectorAll(".o-pop").forEach((p) => p.remove());
    const r = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
    const pop = h("div", { class: "o-pop", role: "dialog" }, content);
    pop.style.top = r.bottom - rr.top + root.scrollTop + 6 + "px";
    pop.style.left = Math.max(8, Math.min(r.left - rr.left, rr.width - 300)) + "px";
    root.append(pop);
    const off = (e) => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener("click", off, true); } };
    setTimeout(() => document.addEventListener("click", off, true), 0);
    return pop;
  };

  P.toast = (ctx, msg, tone) => {
    const t = h("div", { class: "o-toast " + (tone || "") }, msg);
    ctx.root.append(t);
    setTimeout(() => t.classList.add("in"), 10);
    setTimeout(() => { t.classList.remove("in"); setTimeout(() => t.remove(), 300); }, 2600);
  };

  P.lockNote = () => K.S.lock ? h("div", { class: "o-lock" }, P.icon("lock"), "somente leitura: esta instância não grava nada. As mudanças ficam desabilitadas com o motivo à vista.") : null;

  P.srcBadge = (t) => t.src === "manual" ? P.chip("à mão", "warn", "categoria escolhida à mão") : t.src === "regra" ? P.chip("regra", "", "regra #" + t.rule) : P.chip("automática", "ghost", "sem regra: classificada automaticamente");

  const isRefundRow = (t) => t.flow === "gasto" && (t.at === "CREDIT" ? t.a < 0 : t.a > 0);
  const loanWho = (t) => (t.m === "emprestimo" && K.catName(t.c) ? K.catLabel(t.m, t.c) : null);
  const FLOWTONE_TXT = { entrou: "pos", voltou: "pos", investido: "acc", emprestimo: "acc", interno: "o-dim" };
  P.txLabel = (t) => {
    if (isRefundRow(t)) return { text: t.refundTax ? "IOF devolvido" : t.refundOf ? "devolução de " + K.catLabel(t.refundOf.m, t.refundOf.c) + " de " + K.dShort(t.refundOf.d) : "devolução", tone: "pos" };
    if (t.flow === "gasto") return t.dark ? { text: "sem categoria", chip: "warn", title: K.catLabel(t.m, t.c) } : { text: K.catLabel(t.m, t.c) };
    if (t.flowP === "emprestou") { const who = loanWho(t); return { text: who ? "emprestado ao " + who : "emprestado (a receber)", tone: "acc" }; }
    if (t.flowP === "devolveram") { const who = loanWho(t); return { text: who ? who + " te devolveu" : "te devolveram", tone: "acc" }; }
    if (t.flowP === "renda_outra" && K.catName(t.c)) return { text: t.m === "pessoas" ? "recebido de " + K.catLabel(t.m, t.c) : K.catLabel(t.m, t.c), tone: "pos" };
    if (t.flowP === "interno" && K.catName(t.c)) return { text: K.catLabel(t.m, t.c), tone: "o-dim" };
    const f = K.FLOWS[t.flowP];
    if (f) return { text: f.label, tone: FLOWTONE_TXT[f.group] || "" };
    return { text: K.catLabel(t.m, t.c), tone: t.sw ? "o-dim" : "" };
  };
  P.countsAs = (t) => {
    if (t.sw) return "vai-e-vem automático do CDB (não conta)";
    const v = K.money(Math.abs(t.a));
    if (isRefundRow(t)) return t.refundTax ? "devolução: abate " + v + " de IOF" : t.refundOf ? "devolução: abate " + v + " de " + K.catLabel(t.refundOf.m, t.refundOf.c) + " de " + K.dShort(t.refundOf.d) : "devolução: abate " + v + " de " + K.megaLabel(K.spendMega(t));
    if (t.flow === "gasto") return t.dark ? "gasto sem categoria" : "gasto em " + K.megaLabel(t.m);
    if (t.flowP === "estornado") { const o = t.reversalOf || t.reversedBy; return o ? "estornado: anula o lançamento de " + K.dShort(o.d) + " (" + K.money(o.a) + "), não conta" : "estornado, não conta"; }
    if (t.flowP === "interno") return t.k === "payment" || /^pagamento_/.test(t.c || "") ? "pagamento da fatura" : t.c === "devolucao_saldo_credor" ? "devolução de saldo credor do cartão" : "entre suas contas";
    if (t.flowP === "emprestou" || t.flowP === "devolveram") return P.txLabel(t).text;
    return K.FLOWS[t.flowP] ? K.FLOWS[t.flowP].label : K.catLabel(t.m, t.c);
  };
  const PT_TYPE = { contains: "contém", startswith: "começa com", exact: "é igual a", regex: "segue o padrão" };
  P.ruleText = (r) => "descrição " + (PT_TYPE[r.pattern_type] || "contém") + ' "' + r.pattern + '"' + (r.account_type ? " · só " + (K.ACC_LABEL[r.account_type] || r.account_type) : "") + (r.sign ? " · só " + (r.sign === "debit" ? "saída" : "entrada") : "");
  P.conflictText = (cs) => {
    const list = cs.filter((c) => c.rule);
    if (!list.length) return "";
    const n = list.reduce((x, c) => x + c.n, 0);
    const minP = Math.min(...list.map((c) => c.rule.priority));
    const who = list.length === 1 ? "a regra #" + list[0].rule.id + " já decide " : "as regras " + list.map((c) => "#" + c.rule.id + " (" + K.int(c.n) + ")").join(", ") + " já decidem ";
    return who + K.int(n) + " desses; " + (minP > 0 ? "use um número de ordem menor que " + minP : "desligue ou edite " + (list.length === 1 ? "essa regra" : "essas regras"));
  };

  P.txRow = (ctx, t, opts) => {
    const sel = opts && opts.sel;
    const tr = h("tr", { class: "o-tx" + (t.dark ? " dark" : "") + (sel && sel.has(t.id) ? " sel" : ""), tabindex: 0, "data-id": t.id, on: { click: () => ctx.openTx(t.id), keydown: (e) => { if (e.key === "Enter") ctx.openTx(t.id); } } });
    if (sel) {
      const cb = h("input", { type: "checkbox", checked: sel.has(t.id), "aria-label": "selecionar", on: { click: (e) => e.stopPropagation(), change: () => { sel.has(t.id) ? sel.delete(t.id) : sel.add(t.id); opts.onSel && opts.onSel(); } } });
      tr.append(h("td", { class: "o-cb" }, cb));
    }
    tr.append(
      h("td", { class: "o-num o-dim" }, K.dShort(t.d), h("span", { class: "o-yr" }, "/" + t.d.slice(2, 4))),
      h("td", { class: "o-acc" }, K.ACC_LABEL[t.at]),
      h("td", { class: "o-desc" }, h("span", null, t.ds), K.fxText(t.fx) ? h("span", { class: "o-fx" }, " " + K.fxText(t.fx)) : null),
      h("td", { class: "o-cat" }, (() => { const l = P.txLabel(t); return l.chip ? P.chip(l.text, l.chip, l.title) : h("span", { class: l.tone || null, title: l.title || null }, l.text); })()),
      h("td", { class: "o-r" }, P.money(t.at === "CREDIT" ? -t.a : t.a)),
      opts && opts.noSrc ? null : h("td", { class: "o-src" }, P.srcBadge(t)));
    return tr;
  };

  P.txTable = (ctx, txs, o) => {
    o = o || {};
    const st = o.state || { page: 0, sel: new Set(), sort: "data", dir: "desc" };
    const size = o.pageSize || 50;
    const wrap = h("div", { class: "o-txwrap" });
    const draw = () => {
      wrap.textContent = "";
      const sorted = K.sortTx(txs, st.sort, st.dir);
      const pages = Math.max(1, Math.ceil(sorted.length / size));
      if (st.page >= pages) st.page = pages - 1;
      const rows = sorted.slice(st.page * size, st.page * size + size);
      const table = h("table", { class: "o-table" + (o.dense ? " dense" : "") },
        P.txHead({ state: st, rows, select: o.select, noSrc: o.noSrc, onSort: draw, onSel: draw }),
        h("tbody", null, rows.length ? rows.map((t) => P.txRow(ctx, t, { sel: o.select ? st.sel : null, onSel: draw, noSrc: o.noSrc })) : h("tr", null, h("td", { colspan: 7, class: "o-empty" }, o.empty || "nada aqui com esses filtros"))));
      wrap.append(h("div", { class: "o-scrollx" }, table));
      if (pages > 1 || o.showCount) wrap.append(h("div", { class: "o-pager" },
        h("span", { class: "o-dim" }, K.pl(sorted.length, "lançamento") + " · página " + (st.page + 1) + " de " + pages),
        P.btn("← anterior", () => { st.page = Math.max(0, st.page - 1); draw(); }, "ghost sm", { disabled: st.page === 0 }),
        P.btn("próxima →", () => { st.page = Math.min(pages - 1, st.page + 1); draw(); }, "ghost sm", { disabled: st.page >= pages - 1 })));
      if (o.select && st.sel.size) wrap.append(P.bulkBar(ctx, st.sel, draw));
    };
    draw();
    wrap.redraw = draw;
    return wrap;
  };

  P.txHead = (o) => {
    const st = o.state;
    const th = (label, key, cls) => h("th", { class: [cls, key === "valor" ? "o-r" : null].filter(Boolean).join(" ") || null }, key ? h("button", { type: "button", class: "o-sort" + (st.sort === key ? " on" : ""), on: { click: () => { st.dir = st.sort === key && st.dir === "desc" ? "asc" : "desc"; st.sort = key; st.page = 0; o.onSort(); } } }, label, st.sort === key ? (st.dir === "desc" ? " ↓" : " ↑") : "") : label);
    const selAll = o.select ? h("input", { type: "checkbox", "aria-label": "marcar a página", checked: o.rows.length > 0 && o.rows.every((r) => st.sel.has(r.id)), on: { change: (e) => { o.rows.forEach((r) => (e.target.checked ? st.sel.add(r.id) : st.sel.delete(r.id))); o.onSel(); } } }) : null;
    return h("thead", null, h("tr", null, o.select ? h("th", { class: "o-cb" }, selAll) : null, th("data", "data"), th("conta", null, "o-acc"), th("descrição", "desc"), th("categoria", "cat"), th("valor", "valor"), o.noSrc ? null : th("origem", null, "o-src")));
  };

  const BASE_MEGAS = ["alimentacao", "compra_loja", "compra_online", "moradia", "utilidades", "transporte", "saude", "assinatura", "pessoas", "emprestimo", "doacao", "saque", "taxas", "renda", "pix_out", "transferencia", "outros", "internal"];
  P.megaOptions = () => BASE_MEGAS.concat([...new Set((K.TX || []).map((t) => t.m).filter((m) => m && !BASE_MEGAS.includes(m)))].sort());

  P.bulkBar = (ctx, sel, done) => {
    const id = "bk" + Math.random().toString(36).slice(2, 7);
    const mega = h("select", { id: id + "m", "aria-label": "grupo" }, h("option", { value: "" }, "grupo…"), P.megaOptions().filter((m) => m !== "internal").map((m) => h("option", { value: m }, K.megaLabel(m))));
    const cat = h("input", { id: id + "c", placeholder: "categoria", "aria-label": "categoria" });
    const inter = h("input", { type: "checkbox", id: id + "i" });
    return h("div", { class: "o-bulk" },
      h("b", null, K.pl(sel.size, "selecionado")), mega, cat, h("label", { class: "o-inline" }, inter, " entre suas contas"),
      P.btn("aplicar aos selecionados", async () => {
        if (!mega.value && !cat.value && !inter.checked) { P.toast(ctx, "escolha um grupo, uma categoria ou marque 'entre suas contas'", "warn"); return; }
        const ids = [...sel];
        if (!ids.length) return;
        sel.clear();
        const r = await K.categorize(ids, { mode: "once", mega: mega.value || null, category: cat.value ? K.catFromLabel(cat.value) : null, is_internal: inter.checked });
        if (!r.ok) { ids.forEach((x) => sel.add(x)); P.toast(ctx, r.why, "err"); done && done(); return; }
        P.toast(ctx, K.pl(ids.length, "lançamento categorizado", "lançamentos categorizados"));
      }, "", { disabled: K.S.lock, title: K.S.lock ? "somente leitura" : null }),
      P.btn("limpar seleção", () => { sel.clear(); done && done(); }, "ghost"));
  };

  P.drawer = (ctx) => {
    const panel = h("div", { class: "o-drawer-panel", role: "dialog", "aria-label": "lançamento" });
    const shade = h("div", { class: "o-drawer", on: { click: (e) => { if (e.target === shade) close(); } } }, panel);
    let cur = null;
    const close = () => { shade.classList.remove("open"); cur = null; };
    const open = (id) => { cur = K.TX.find((t) => t.id === id); if (!cur) return; draw(); shade.classList.add("open"); };
    const draw = () => {
      const t = cur; panel.textContent = "";
      const rule = t.rule != null ? K.S.rules.find((r) => r.id === t.rule) : null;
      const ov = K.S.overrides.get(t.id);
      const cat0 = K.catName(t.c);
      const f = { mode: "once", mega: t.m || "outros", category: cat0, internal: t.m === "internal", pattern_type: "contains", pattern: suggestPattern(t.ds), priority: 50, note: K.S.notes.get(t.id) || "", account_type: t.at, sign: K.txSign(t.at, t.a) };
      const catId = () => K.catFromLabel(f.category, t.c);
      const prev = h("div", { class: "o-preview" });
      const upd = () => {
        prev.textContent = "";
        if (f.mode !== "rule") return;
        const p = K.previewRule({ ...f, category: catId(), mega: f.internal ? "internal" : f.mega, is_internal: f.internal });
        prev.append(h("div", null, h("b", null, K.pl(p.n, "lançamento combina", "lançamentos combinam")), " · ", K.pl(p.changes, "muda de categoria", "mudam de categoria")),
          p.conflicts.length ? h("div", { class: "o-warnline" }, P.conflictText(p.conflicts)) : null,
          h("div", { class: "o-mini" }, p.txs.slice(0, 5).map((x) => h("div", null, K.dShort(x.d) + " · " + x.ds + " · " + K.money(x.at === "BANK" ? x.a : -x.a)))));
      };
      const inp = (key, attrs) => h(attrs && attrs.tag || "input", Object.assign({ value: f[key] == null ? "" : f[key], on: { input: (e) => { f[key] = e.target.type === "number" ? +e.target.value : e.target.value; upd(); } } }, attrs || {}));
      const dl = "dl" + Math.random().toString(36).slice(2, 7);
      const modeR = (v, label) => h("label", { class: "o-radio" }, h("input", { type: "radio", name: dl + "mode", checked: f.mode === v, on: { change: () => { f.mode = v; ruleBox.hidden = v !== "rule"; upd(); save.textContent = v === "rule" ? "criar regra e aplicar" : "salvar"; } } }), label);
      const ruleBox = h("div", { class: "o-rulebox", hidden: true },
        h("label", null, "tipo", h("select", { on: { change: (e) => { f.pattern_type = e.target.value; upd(); } } }, ["contains", "startswith", "exact", "regex"].map((x) => h("option", { value: x }, PT_TYPE[x])))),
        h("label", { class: "grow" }, "texto", inp("pattern")),
        h("label", null, "ordem (menor decide primeiro)", inp("priority", { type: "number", min: 1, max: 999 })),
        h("label", null, "vale pra", h("select", { on: { change: (e) => { f.account_type = e.target.value || null; upd(); } } }, h("option", { value: t.at, selected: true }, "só " + K.ACC_LABEL[t.at]), h("option", { value: "" }, "todas as contas"))),
        h("label", null, "sentido", h("select", { on: { change: (e) => { f.sign = e.target.value || null; upd(); } } }, h("option", { value: f.sign, selected: true }, f.sign === "debit" ? "só saída" : "só entrada"), h("option", { value: "" }, "entrada e saída"))),
        prev);
      const catList = h("datalist", { id: dl + "c" });
      const fillCats = () => { catList.textContent = ""; [...new Set(K.TX.filter((x) => x.m === f.mega).map((x) => K.catName(x.c)).filter(Boolean))].sort().forEach((c) => catList.append(h("option", { value: c }))); };
      const catIn = inp("category", { placeholder: "ex.: mercado, aluguel, presente…", list: dl + "c" });
      const opts = P.megaOptions();
      if (f.mega && !opts.includes(f.mega)) opts.unshift(f.mega);
      const icb = h("input", { type: "checkbox", checked: f.internal, on: { change: (e) => { f.internal = e.target.checked; if (f.internal) f.mega = "internal"; else if (f.mega === "internal") f.mega = ""; gsel.value = f.mega; fillCats(); upd(); } } });
      const gsel = h("select", { on: { change: (e) => { const was = f.mega; f.mega = e.target.value; f.internal = f.mega === "internal"; icb.checked = f.internal; if (K.DARK.includes(was) && f.category === cat0) { f.category = ""; catIn.value = ""; } fillCats(); upd(); } } },
        h("option", { value: "", disabled: true, selected: !f.mega }, "escolha um grupo…"),
        opts.map((m) => h("option", { value: m, selected: f.mega === m }, K.megaLabel(m))));
      fillCats();
      const save = P.btn("salvar", async () => {
        if (!f.internal && (!f.mega || f.mega === "internal")) { P.toast(ctx, "escolha um grupo pra esse lançamento", "warn"); gsel.focus(); return; }
        const category = catId();
        if (f.mode === "rule" && !category) { P.toast(ctx, "escreva a categoria da regra", "warn"); catIn.focus(); return; }
        const body = { mode: f.mode, mega: f.internal ? "internal" : f.mega, category: category || null, is_internal: f.internal, note: f.note || null, pattern_type: f.pattern_type, pattern: f.pattern, priority: f.priority, account_type: f.account_type || null, sign: f.sign || null };
        save.disabled = true;
        const r = await K.categorize([t.id], body);
        save.disabled = false;
        if (!r.ok) { P.toast(ctx, r.why, "err"); return; }
        close();
        P.toast(ctx, f.mode === "rule" ? "regra #" + r.rule_id + " criada · " + K.pl(r.changed, "lançamento mudou", "lançamentos mudaram") : "salvo");
      }, "", { disabled: K.S.lock, title: K.S.lock ? "somente leitura" : null });
      const docName = t.doc != null && K.DOCS[t.doc] ? K.DOCS[t.doc] : null;
      const fx = K.fxText(t.fx, true);
      const notSalary = t.flowP === "salario_conta_sua" ? P.btn("não era salário", async () => { const r = await K.categorize([t.id], { mode: "once", mega: "internal", category: "transferencia_propria", is_internal: true }); if (!r.ok) P.toast(ctx, r.why, "err"); else { close(); P.toast(ctx, "não conta mais como salário"); } }, "ghost sm", { disabled: K.S.lock }) : null;
      const where = (m, c) => K.megaLabel(m) + (K.catName(c) && K.catLabel(m, c) !== K.megaLabel(m) ? " / " + K.catLabel(m, c) : "");
      panel.append(
        h("header", { class: "o-drawer-h" }, h("div", null, h("div", { class: "o-eyebrow" }, t.at === "BANK" ? "conta corrente" : t.at === "BENEFIT" ? "vale-refeição (Swile)" : "cartão", " · ", K.dLabel(t.d)), h("h3", null, t.ds)), h("button", { type: "button", class: "o-iconbtn", "aria-label": "fechar", on: { click: close } }, P.icon("x"))),
        h("div", { class: "o-drawer-b" },
          h("div", { class: "o-bigv o-num " + (t.a > 0 === (t.at !== "CREDIT") ? "pos" : "neg") }, K.money(t.at === "CREDIT" ? -t.a : t.a)),
          fx ? h("div", { class: "o-kv" }, h("span", null, "câmbio"), h("span", { class: "o-num" }, fx)) : null,
          docName ? h("div", { class: "o-kv" }, h("span", null, "veio de"), h("button", { type: "button", class: "o-link", on: { click: () => { close(); ctx.openDoc && ctx.openDoc(docName.i); } } }, docName.fn)) : null,
          h("div", { class: "o-kv" }, h("span", null, "conta como"), h("span", { class: "o-row" }, h("span", null, P.countsAs(t)), notSalary)),
          h("section", { class: "o-why" }, h("h4", null, "por que está nesta categoria"),
            ov ? h("div", null, P.chip("à mão", "warn"), " ", where(t.m, t.c), " ", P.btn("desfazer o manual", async () => { const r = await K.categorize([t.id], { mode: "clear" }); if (!r.ok) P.toast(ctx, r.why, "err"); else { close(); P.toast(ctx, "voltou pra regra"); } }, "ghost sm", { disabled: K.S.lock })) :
              rule ? h("div", null, "regra #" + rule.id + ": " + P.ruleText(rule) + " → " + where(rule.mega, rule.category), " ", ctx.openRule ? P.btn("abrir regra", () => { close(); ctx.openRule(rule.id); }, "ghost sm") : null) :
                h("div", { class: "o-dim" }, "sem regra: classificado automaticamente como " + where(t.m, t.c))),
          h("section", { class: "o-edit" }, h("h4", null, "pra que foi esse dinheiro"),
            h("div", { class: "o-row" },
              h("label", null, "grupo", gsel),
              h("label", { class: "grow" }, "categoria", catIn, catList)),
            h("label", { class: "o-inline" }, icb, " é dinheiro meu entre minhas contas (não é gasto nem renda)"),
            h("div", { class: "o-row" }, modeR("once", "só esta"), modeR("rule", "esta e todas parecidas (regra)")),
            ruleBox,
            h("label", null, "nota", inp("note", { tag: "textarea", rows: 2, placeholder: "opcional" })),
            h("div", { class: "o-actions" },
              t.at === "BANK" && (t.flow === "gasto" || K.S.loans.has(t.id)) ? P.btn(K.S.loans.has(t.id) ? "não é mais a receber" : "marcar como empréstimo (a receber)", async () => { const was = K.S.loans.has(t.id); const r = await K.loanMark(t.id); if (!r.ok) P.toast(ctx, r.why, "err"); else { close(); P.toast(ctx, was ? "desmarcado" : "marcado como a receber"); } }, "ghost", { disabled: K.S.lock }) : null,
              P.btn("cancelar", close, "ghost"), save),
            P.lockNote())));
    };
    shade.open = open; shade.close = close;
    return shade;
  };
  function suggestPattern(ds) {
    let s = K.norm(ds).replace(/\d{2}\/\d{2}$/, "").replace(/-\d{2}\/\d{2}$/, "").trim();
    s = s.replace(/\s+\d[\d.\-/#]*$/, "").trim();
    return s.split(" ").slice(0, 4).join(" ");
  }
  P.suggestPattern = suggestPattern;

  P.ruleEditor = (ctx, o) => {
    o = o || {};
    const st = o.state || { q: "", mega: "", show: "todas", edit: null, confirm: null };
    const wrap = h("div", { class: "o-rules" });
    const form = { pattern_type: "contains", pattern: "", mega: "alimentacao", category: "", account_type: "", sign: "", priority: 100, is_internal: false };
    const draw = () => {
      wrap.textContent = "";
      const stats = K.ruleStats();
      const dupIds = new Set(stats.dups.flat());
      const megas = [...new Set(K.S.rules.map((r) => r.mega))].sort();
      let list = K.S.rules.slice().sort((a, b) => a.priority - b.priority || a.id - b.id);
      if (st.mega) list = list.filter((r) => r.mega === st.mega);
      if (st.q) list = list.filter((r) => r.pattern.includes(K.norm(st.q)) || K.norm(K.catLabel(r.mega, r.category)).includes(K.norm(st.q)));
      if (st.show === "problemas") list = list.filter((r) => dupIds.has(r.id) || stats.shadowed.has(r.id) || (r.enabled && !stats.matches.get(r.id)));
      const prev = h("div", { class: "o-preview" });
      const upd = () => { prev.textContent = ""; if (!form.pattern) return; const p = K.previewRule({ ...form, category: K.catFromLabel(form.category), is_internal: form.is_internal || form.mega === "internal", account_type: form.account_type || null, sign: form.sign || null }); prev.append(h("b", null, K.pl(p.n, "lançamento combina", "lançamentos combinam")), " · " + K.pl(p.changes, "muda", "mudam"), p.conflicts.length ? h("div", { class: "o-warnline" }, P.conflictText(p.conflicts)) : null); };
      const fi = (k, attrs) => h(attrs && attrs.tag || "input", Object.assign({ value: form[k], on: { input: (e) => { form[k] = e.target.type === "number" ? +e.target.value : e.target.type === "checkbox" ? e.target.checked : e.target.value; upd(); }, change: (e) => { form[k] = e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" ? +e.target.value : e.target.value; upd(); } } }, attrs || {}));
      const sel = (k, opts) => h("select", { on: { change: (e) => { form[k] = e.target.value; upd(); } } }, opts.map(([v, l]) => h("option", { value: v, selected: form[k] === v }, l)));
      wrap.append(
        h("details", { class: "o-newrule", open: o.openNew || null }, h("summary", null, "nova regra"),
          h("div", { class: "o-grid-form" },
            h("label", null, "tipo", sel("pattern_type", [["contains", PT_TYPE.contains], ["startswith", PT_TYPE.startswith], ["exact", PT_TYPE.exact], ["regex", PT_TYPE.regex]])),
            h("label", { class: "span2" }, "texto da descrição", fi("pattern", { placeholder: "ex.: padaria" })),
            h("label", null, "grupo", sel("mega", P.megaOptions().map((m) => [m, K.megaLabel(m)]))),
            h("label", null, "categoria", fi("category", { placeholder: "ex.: padaria" })),
            h("label", null, "vale pra", sel("account_type", [["", "todas as contas"], ["BANK", "só conta"], ["CREDIT", "só cartão"], ["BENEFIT", "só vale"]])),
            h("label", null, "sentido", sel("sign", [["", "entrada e saída"], ["debit", "só saída"], ["credit", "só entrada"]])),
            h("label", null, "ordem (número menor decide primeiro: 10 vence 50)", fi("priority", { type: "number", min: 0, max: 999 })),
            h("label", { class: "o-inline span2" }, fi("is_internal", { type: "checkbox", checked: form.is_internal }), " entre suas contas (não é gasto nem renda)"),
            prev,
            P.btn("criar regra", async () => { if (!form.pattern) { P.toast(ctx, "escreva o texto que a descrição tem que ter", "warn"); return; } if (!form.category) { P.toast(ctx, "escreva a categoria", "warn"); return; } const r = await K.categorize([], { ...form, category: K.catFromLabel(form.category), is_internal: form.is_internal || form.mega === "internal", mode: "rule", account_type: form.account_type || null, sign: form.sign || null }); if (!r.ok) P.toast(ctx, r.why, "err"); else P.toast(ctx, "regra #" + r.id + " · " + K.pl(r.changed, "lançamento mudou", "lançamentos mudaram")); }, "", { disabled: K.S.lock }))),
        h("div", { class: "o-toolbar" },
          h("input", { type: "search", placeholder: "procurar regra…", value: st.q, "aria-label": "procurar regra", on: { input: (e) => { st.q = e.target.value; clearTimeout(st.t); st.t = setTimeout(() => { draw(); const i = wrap.querySelector("input[type=search]"); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 200); } } }),
          h("select", { "aria-label": "grupo", on: { change: (e) => { st.mega = e.target.value; draw(); } } }, h("option", { value: "" }, "todos os grupos"), megas.map((m) => h("option", { value: m, selected: st.mega === m }, K.megaLabel(m) + " (" + K.S.rules.filter((r) => r.mega === m).length + ")"))),
          h("select", { "aria-label": "mostrar", on: { change: (e) => { st.show = e.target.value; draw(); } } }, h("option", { value: "todas" }, "todas"), h("option", { value: "problemas", selected: st.show === "problemas" }, "só as com problema")),
          P.btn("reaplicar as regras em tudo (o que você categorizou à mão fica)", async () => { const r = await K.recategorizeAll(); r.ok ? P.toast(ctx, K.pl(r.changed, "lançamento mudou", "lançamentos mudaram") + " · " + K.pl(r.skipped, "categorizado à mão ficou como estava", "categorizados à mão ficaram como estavam")) : P.toast(ctx, r.why, "err"); }, "ghost", { disabled: K.S.lock })),
        h("div", { class: "o-dim o-small" }, K.pl(list.length, "regra") + " · " + K.pl(stats.dups.length, "duplicada") + " · " + K.pl(stats.shadowed.size, "nunca decide nada", "nunca decidem nada") + " (outra regra decide antes) · ordem: número menor decide primeiro (10 vence 50)"),
        h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense" },
          h("thead", null, h("tr", null, h("th", { class: "o-r" }, "ordem"), h("th", null, "quando a descrição…"), h("th", null, "vale pra"), h("th", null, "vira"), h("th", { class: "o-r" }, "lançamentos"), h("th", null, ""), h("th", null, ""))),
          h("tbody", null, list.map((r) => {
            const n = stats.matches.get(r.id) || 0;
            const flags = [];
            if (dupIds.has(r.id)) flags.push(P.chip("duplicada", "warn"));
            if (stats.shadowed.has(r.id)) flags.push(P.chip("nunca decide (" + K.int(stats.shadowed.get(r.id)) + ")", "warn", "combina com " + K.pl(stats.shadowed.get(r.id), "lançamento") + ", mas outra regra com número de ordem menor decide antes"));
            if (!r.enabled) flags.push(P.chip("desligada", "ghost"));
            if (r.fresh) flags.push(P.chip("nova", "acc"));
            const editing = st.edit === r.id;
            const tr = h("tr", { class: r.enabled ? "" : "off" },
              h("td", { class: "o-r o-num" }, r.priority),
              h("td", null, h("span", { class: "o-dim" }, (PT_TYPE[r.pattern_type] || "contém") + " "), h("code", null, r.pattern)),
              h("td", { class: "o-dim" }, [r.account_type ? K.ACC_LABEL[r.account_type] || r.account_type : "tudo", r.sign === "debit" ? "saída" : r.sign === "credit" ? "entrada" : null].filter(Boolean).join(" · ")),
              h("td", null, K.megaLabel(r.mega), K.catName(r.category) && K.catLabel(r.mega, r.category) !== K.megaLabel(r.mega) ? " / " + K.catLabel(r.mega, r.category) : ""),
              h("td", { class: "o-r" }, n ? h("button", { type: "button", class: "o-link", on: { click: () => ctx.showTx && ctx.showTx({ rule: r.id }) } }, K.int(n)) : h("span", { class: "o-dim" }, "0")),
              h("td", null, flags),
              h("td", { class: "o-rowact" },
                P.btn("editar", () => { st.edit = editing ? null : r.id; draw(); }, "ghost sm", { disabled: K.S.lock }),
                P.btn(r.enabled ? "desligar" : "ligar", async () => { const x = await K.ruleOp("toggle", r.id); x.ok ? P.toast(ctx, K.pl(x.changed, "lançamento mudou", "lançamentos mudaram")) : P.toast(ctx, x.why, "err"); }, "ghost sm", { disabled: K.S.lock }),
                st.confirm === r.id ? h("span", { class: "o-confirm" }, "apagar #" + r.id + "? ", P.btn("sim, apagar", async () => { st.confirm = null; const x = await K.ruleOp("delete", r.id); x.ok ? P.toast(ctx, "apagada · " + K.pl(x.changed, "lançamento mudou", "lançamentos mudaram")) : P.toast(ctx, x.why, "err"); }, "danger sm"), P.btn("não", () => { st.confirm = null; draw(); }, "ghost sm")) :
                  P.btn("apagar", () => { st.confirm = r.id; draw(); }, "ghost sm danger-t", { disabled: K.S.lock })));
            if (!editing) return tr;
            const ef = { pattern: r.pattern, priority: r.priority, mega: r.mega, category: r.category };
            const er = h("tr", { class: "o-editrow" }, h("td", { colspan: 7 }, h("div", { class: "o-row" },
              h("label", { class: "grow" }, "texto", h("input", { value: ef.pattern, on: { input: (e) => (ef.pattern = e.target.value) } })),
              h("label", null, "ordem", h("input", { type: "number", value: ef.priority, on: { input: (e) => (ef.priority = +e.target.value) } })),
              h("label", null, "grupo", h("select", { on: { change: (e) => (ef.mega = e.target.value) } }, P.megaOptions().map((m) => h("option", { value: m, selected: m === ef.mega }, K.megaLabel(m))))),
              h("label", null, "categoria", h("input", { value: ef.category, on: { input: (e) => (ef.category = e.target.value) } })),
              P.btn("salvar regra", async () => { const x = await K.ruleOp("edit", r.id, ef); if (x.ok) { st.edit = null; P.toast(ctx, "regra #" + r.id + " salva · " + K.pl(x.changed, "lançamento mudou", "lançamentos mudaram")); } else P.toast(ctx, x.why, "err"); }, ""))));
            return [tr, er];
          })))),
        P.lockNote());
      upd();
    };
    draw();
    wrap.redraw = draw;
    return wrap;
  };

  P.docList = (ctx, o) => {
    o = o || {};
    const st = o.state || { type: "", status: "" };
    const wrap = h("div", { class: "o-docs" });
    const draw = () => {
      wrap.textContent = "";
      let all = K.docStatus().slice().reverse();
      const nBad = all.filter((x) => !x.r.ok).length;
      if (st.type) all = all.filter((x) => x.d.t === st.type);
      if (st.status === "bad") all = all.filter((x) => !x.r.ok);
      if (st.status === "ok") all = all.filter((x) => x.r.ok);
      wrap.append(
        h("div", { class: "o-kpis tight" },
          P.kpi({ label: "documentos importados", value: K.int(K.DOCS.length), sub: K.pl(K.DOCS.filter((d) => d.t === "extrato").length, "extrato") + " · " + K.pl(K.DOCS.filter((d) => d.t === "fatura").length, "fatura") + (K.DOCS.some((d) => d.t === "swile") ? " · " + K.pl(K.DOCS.filter((d) => d.t === "swile").length, "Swile", "Swile") : "") }),
          P.kpi({ label: "não conferem com o PDF", value: K.int(nBad), tone: nBad ? "warn" : "pos", sub: nBad ? "a soma das linhas difere do total impresso" : "tudo confere" })),
        h("div", { class: "o-toolbar" },
          h("select", { "aria-label": "tipo", on: { change: (e) => { st.type = e.target.value; draw(); } } }, [["", "todos"], ["extrato", "só extratos"], ["fatura", "só faturas"], ["swile", "só vale-refeição"]].map(([v, l]) => h("option", { value: v, selected: st.type === v }, l))),
          h("select", { "aria-label": "status", on: { change: (e) => { st.status = e.target.value; draw(); } } }, [["", "todos"], ["bad", "só os que não conferem"], ["ok", "só os que conferem"]].map(([v, l]) => h("option", { value: v, selected: st.status === v }, l)))),
        h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense" },
          h("thead", null, h("tr", null, h("th", null, "tipo"), h("th", null, "período"), h("th", { class: "o-r" }, "totais"), h("th", null, "confere?"), h("th", null, "arquivo"))),
          h("tbody", null, all.map(({ d, r }) => h("tr", { class: "o-click", tabindex: 0, on: { click: () => ctx.openDoc(d.i), keydown: (e) => e.key === "Enter" && ctx.openDoc(d.i) } },
            h("td", null, d.t === "extrato" ? "extrato" : d.t === "swile" ? "vale-refeição (Swile)" : "fatura " + (d.s.card_last4 || "")),
            h("td", { class: "o-num" }, d.t === "extrato" ? K.mLabel(d.y + "-" + String(d.mo).padStart(2, "0")) : d.t === "swile" ? K.dShort(d.s.period_from) + " → " + K.dLabel(d.s.period_to) : "fecha " + K.dLabel(d.s.posting_date || d.y + "-" + String(d.mo).padStart(2, "0") + "-14")),
            h("td", { class: "o-r o-num" }, d.t === "extrato" ? K.moneyK(+d.s.opening_balance) + " → " + K.moneyK(+d.s.closing_balance) : d.t === "swile" ? "saldo " + K.money(+d.s.closing_balance) : K.money(+d.s.total)),
            h("td", null, r.ok ? P.chip("confere", "ok") : P.chip(K.pl(r.bad.length, "soma não bate", "somas não batem"), "warn")),
            h("td", { class: "o-dim o-small" }, d.fn))))))
      );
    };
    draw();
    wrap.redraw = draw;
    return wrap;
  };

  P.docDetail = (ctx, i, o) => {
    const d = K.DOCS[i];
    const r = K.recon(d);
    const s = d.s;
    const kv = d.t === "swile" ? [
      ["período", K.dLabel(s.period_from) + " → " + K.dLabel(s.period_to)], ["extraído em", K.dLabel(s.extracted_on)], ["carteira", (s.wallets || []).join(", ")],
      ["benefício recebido", K.money(+s.deposits_total)], ["créditos (benefício e estornos)", K.money(+s.credits_total)], ["débitos", K.money(+s.debits_total)], ["saldo no fim (soma desde zero)", K.money(+s.closing_balance)], ["movimentos", s.n_movements],
    ] : d.t === "extrato" ? [
      ["período", K.mLong(d.y + "-" + String(d.mo).padStart(2, "0"))], ["saldo inicial (" + K.dLabel(s.opening_date) + ")", K.money(+s.opening_balance)], ["saldo final (" + K.dLabel(s.closing_date) + ")", K.money(+s.closing_balance)],
      ["entradas impressas", K.money(+s.entradas_total)], ["saídas impressas", K.money(+s.saidas_total)], ["foi pro CDB (automático)", K.money(+s.sweep_debit_total)], ["voltou do CDB (automático)", K.money(+s.sweep_credit_total)], ["lançamentos", s.n_transactions],
    ] : [
      ["cartão", (s.card_brand || "") + " " + (s.card_last4 || "")], ["fechamento", K.dLabel(s.posting_date)], ["vencimento", K.dLabel(s.due_date)], ["fatura anterior", K.money(+s.previous_total)], ["pagamento", K.money(+s.payment_amount)],
      ["lançamentos atuais", K.money(+s.current_charges)], ["total desta fatura", K.money(+s.total)], ["IOF", K.money(+s.iof_repasse)], ["limite total / disponível", K.money(+s.limit_total) + " / " + K.money(+s.limit_available)], ["próximo fechamento (estimado)", s.next_close_estimated ? K.dLabel(s.next_close_estimated) : "—"],
    ];
    const marker = (t) => [t.sw ? P.chip("CDB automático", "ghost") : null, t.ji ? P.chip("juros", "ghost") : null, t.intl ? P.chip("internacional", "") : null, t.k === "payment" ? P.chip("pagamento", "ok") : null, t.k === "iof" ? P.chip("IOF", "") : null, t.k === "refund" ? P.chip("estorno", "ok") : null];
    return h("div", { class: "o-docdetail" },
      o && o.back ? P.btn(h("span", null, P.icon("back"), " documentos"), o.back, "ghost sm") : null,
      h("h2", { class: "o-h2" }, d.t === "extrato" ? "extrato de " + K.mLong(d.y + "-" + String(d.mo).padStart(2, "0")) : d.t === "swile" ? "vale-refeição Swile, " + K.dLabel(s.period_from) + " → " + K.dLabel(s.period_to) : "fatura que fechou em " + K.dLabel(s.posting_date), " ", r.ok ? P.chip("confere com o PDF", "ok") : P.chip("não confere", "warn")),
      h("div", { class: "o-dim o-small" }, d.fn),
      h("div", { class: "o-two" },
        h("section", { class: "o-panel" }, h("h4", null, "o que o PDF diz"), h("dl", { class: "o-dl" }, kv.map(([k, v]) => [h("dt", null, k), h("dd", { class: "o-num" }, v)]))),
        h("section", { class: "o-panel" }, h("h4", null, "soma das linhas × o que o PDF imprime"),
          h("div", { class: "o-recon" }, r.rows.map((x) => h("div", { class: "o-reconrow " + (x.ok === false ? "bad" : "ok") },
            h("span", { class: "o-dot " + (x.ok === false ? "err" : "ok") }), h("span", { class: "grow" }, x.label, x.hint ? h("div", { class: "o-dim o-small" }, x.hint) : null),
            h("span", { class: "o-num" }, x.unit === "n" ? K.int(x.computed) : K.money(x.computed)), x.ok === false ? h("span", { class: "o-num o-dim" }, "PDF " + (x.unit === "n" ? K.int(x.expected) + " · dif. " + K.int(x.diff) : K.money(x.expected) + " · dif. " + K.money(x.diff))) : null))))),
      h("h4", null, K.pl(r.txs.length, "lançamento") + " deste documento"),
      h("div", { class: "o-scrollx" }, h("table", { class: "o-table dense" },
        h("thead", null, h("tr", null, h("th", null, "data"), h("th", null, "descrição"), h("th", null, "categoria"), h("th", { class: "o-r" }, "valor"), h("th", { class: "o-r", title: "saldo da conta depois do lançamento. O CDB automático deixa a conta em R$ 1 (R$ 10 até jan/2024) e guarda o resto no CDB" }, "saldo"), h("th", null, "tipo"))),
        h("tbody", null, r.txs.map((t) => h("tr", { class: "o-click", on: { click: () => ctx.openTx(t.id) } }, h("td", { class: "o-num" }, K.dShort(t.d)), h("td", null, t.ds), h("td", { class: "o-dim" }, P.txLabel(t).text), h("td", { class: "o-r" }, P.money(t.a)), h("td", { class: "o-r o-num o-dim" }, t.b != null ? K.money(t.b) : ""), h("td", null, marker(t))))))),
      (() => { const box = h("pre", { class: "o-rawtext" }, "carregando…"); return h("details", { class: "o-raw", on: { toggle: (e) => { if (!e.target.open || box.dataset.done) return; box.dataset.done = "1"; fetch("/api/documents/" + encodeURIComponent(d.id) + "/raw", { credentials: "same-origin" }).then((r) => r.json()).then((x) => { box.textContent = x.raw_text || "(vazio)"; }).catch(() => { box.textContent = "não consegui carregar o texto"; }); } } }, h("summary", null, "texto extraído do PDF"), box); })());
  };

  P.coverageMatrix = (ctx, o) => {
    o = o || {};
    const cov = K.coverage();
    const wrap = h("div", { class: "o-covm" });
    if (!cov.months.length) { wrap.append(h("div", { class: "o-empty" }, "nenhum extrato importado ainda")); return wrap; }
    const years = {};
    for (const c of cov.months) (years[c.month.slice(0, 4)] = years[c.month.slice(0, 4)] || []).push(c);
    const cell = (ok, label) => h("span", { class: "o-cc " + (ok === "na" ? "na" : ok ? "ok" : "miss"), title: ok === "na" ? "sem fatura de cartão nesse período" : label + (ok ? ": tem" : ": falta") });
    wrap.append(h("div", { class: "o-covlegend o-small o-dim" }, h("span", null, cell(true, "PDF"), " tem"), h("span", null, cell(false, "PDF"), " falta"), h("span", null, cell("na"), " sem cartão ainda"), h("span", null, "cada mês: extrato · fatura que fecha no mês · fatura que fecha no mês seguinte")));
    for (const y of Object.keys(years).sort().reverse()) {
      wrap.append(h("div", { class: "o-covy" }, h("div", { class: "o-covyl" }, y), h("div", { class: "o-covrow" }, years[y].map((c) => {
        const has = (k) => (c.card === "na" && k !== "extrato" ? "na" : !c.miss.some((x) => x.k === k));
        const na = c.card === "na";
        return h("button", { type: "button", class: "o-covcell" + (na ? " na" : c.complete ? " ok" : "") + (K.S.month === c.month ? " cur" : ""), title: K.mLong(c.month) + (na ? (has("extrato") ? ": extrato ok" : ": falta o extrato") + " · sem fatura de cartão nesse período" : c.complete ? ": completo" : ": " + K.covReason(c)), on: { click: () => o.onMonth ? o.onMonth(c.month) : null } },
          h("span", { class: "o-covm-l" }, K.mLabel(c.month).slice(0, 3)), h("span", { class: "o-covdots" }, cell(has("extrato"), "extrato"), cell(has("fatura_mes"), "fatura do mês"), cell(has("fatura_seguinte"), "fatura seguinte")));
      }))));
    }
    return wrap;
  };

  P.pendingBox = (ctx, o) => {
    const pend = K.pending();
    const now = pend.filter((p) => !p.later), later = pend.filter((p) => p.later);
    return h("div", { class: "o-pending" },
      h("h4", null, now.length ? "baixar agora (" + now.length + ")" : "nada pra baixar agora"),
      now.map((p) => h("div", { class: "o-pend" }, h("span", { class: "o-dot warn" }), h("div", null, h("b", null, p.label), h("div", { class: "o-dim o-small" }, p.why + " · " + p.where)))),
      K.FOLDER.length && K.S.state !== "vazia" ? h("div", { class: "o-pend" }, h("span", { class: "o-dot info" }), h("div", null, h("b", null, "na sua pasta e ainda fora do ofin: " + K.FOLDER[0].fn), h("div", { class: "o-dim o-small" }, K.FOLDER[0].what + "; " + K.FOLDER[0].fate))) : null,
      later.length ? h("div", { class: "o-dim o-small o-later" }, "depois: ", later.map((p) => p.label + " (" + p.why + ")").join(" · ")) : null,
      o && o.steps === false ? null : h("details", { class: "o-steps" }, h("summary", null, "como baixar e importar"),
        h("ol", null,
          h("li", null, "extrato: site do Itaú → página inicial → box ", h("b", null, "documentos"), " (canto inferior direito) → ", h("b", null, "Extrato mensal consolidado"), " → mês fechado → PDF"),
          h("li", null, "fatura: app do Itaú → ", h("b", null, "Cartões → Acessar faturas"), " → fatura fechada (pela data de fechamento, ~dia 14) → PDF"),
          h("li", null, "salvar em ", h("code", null, "~/Documents/fin/")),
          h("li", null, "rodar ", h("code", null, "bash ~/Projects/ofin/scripts/sync-import.sh"), " (pode rodar de novo à vontade: PDF que já entrou é ignorado)"))));
  };

  P.bars = (ctx, months, o) => {
    o = o || {};
    const W = 640, H = o.h || 200, pad = { l: 44, r: 12, t: 12, b: 24 };
    const data = months.map((m) => { const a = K.agg(m); return { m, inc: a.entrouP + a.rendP, out: a.gastou, inv: Math.max(0, a.investLiq), rate: a.rate, cov: K.monthCov(m) }; });
    const maxV = Math.max(1, ...data.map((d) => Math.max(d.inc, d.out + (o.stackInv ? d.inv : 0))));
    const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
    const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / maxV);
    const svg = S("svg", { viewBox: `0 0 ${W} ${H}`, class: "o-chart", role: "img", "aria-label": "entrou e gastou por mês" });
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) { const v = (maxV / ticks) * i; svg.append(S("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "o-grid" }), S("text", { x: pad.l - 6, y: y(v) + 3, class: "o-axis", "text-anchor": "end" }, K.S.hide ? "" : K.moneyK(v).replace("R$ ", ""))); }
    data.forEach((d, i) => {
      const x = pad.l + i * bw;
      const g = S("g", { class: "o-barg" + (d.m === K.S.month ? " cur" : ""), on: { click: () => o.onMonth && o.onMonth(d.m) } });
      const w = Math.max(1, bw * 0.38);
      g.append(S("rect", { x: x + bw * 0.1, y: y(d.inc), width: w, height: Math.max(0, H - pad.b - y(d.inc)), class: "o-bar in" }));
      g.append(S("rect", { x: x + bw * 0.1 + w, y: y(d.out), width: w, height: Math.max(0, H - pad.b - y(d.out)), class: "o-bar out" + (d.cov && d.cov.miss.some((x) => x.k === "extrato") ? " inc" : "") }));
      if (o.stackInv && d.inv > 0) g.append(S("rect", { x: x + bw * 0.1 + w, y: y(d.out + d.inv), width: w, height: Math.max(0, y(d.out) - y(d.out + d.inv)), class: "o-bar inv" }));
      g.append(S("rect", { x, y: pad.t, width: bw, height: H - pad.t - pad.b, class: "o-hit" }, S("title", null, K.mLong(d.m) + "\nentrou " + K.money(d.inc) + "\ngastou " + K.money(d.out) + (d.inv ? "\nfoi pra investimentos " + K.money(d.inv) : "") + (d.cov && !d.cov.complete ? "\nincompleto: " + K.covReason(d.cov) : ""))));
      if (data.length <= 14 || i % Math.ceil(data.length / 12) === 0) svg.append(S("text", { x: x + bw / 2, y: H - 8, class: "o-axis", "text-anchor": "middle" }, data.length > 14 ? K.mLabel(d.m).replace("/20", "/") : K.mLabel(d.m).slice(0, 3)));
      svg.append(g);
    });
    if (o.rate) {
      const pts = data.map((d, i) => (d.rate == null ? null : [pad.l + i * bw + bw / 2, pad.t + (H - pad.t - pad.b) * (1 - (d.rate + 1) / 2)]));
      let path = ""; let pen = false;
      pts.forEach((p) => { if (!p) { pen = false; return; } path += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; });
      svg.append(S("path", { d: path, class: "o-rate" }));
    }
    return h("div", { class: "o-chartwrap" }, svg, h("div", { class: "o-legend o-small" }, h("span", null, h("i", { class: "sw in" }), "entrou"), h("span", null, h("i", { class: "sw out" }), "gastou (conta + fatura paga)"), o.stackInv ? h("span", null, h("i", { class: "sw inv" }), "investiu") : null, h("span", null, h("i", { class: "sw inc" }), "falta o extrato"), o.rate ? h("span", null, h("i", { class: "sw rate" }), "quanto sobrou do que entrou (%)") : null));
  };

  P.spark = (vals, o) => {
    o = o || {};
    const W = o.w || 120, H = o.h || 28;
    const max = Math.max(1, ...vals.map((v) => Math.abs(v || 0)));
    const svg = S("svg", { viewBox: `0 0 ${W} ${H}`, class: "o-spark", "aria-hidden": "true" });
    const step = W / Math.max(1, vals.length - 1);
    let d = ""; vals.forEach((v, i) => { d += (i ? "L" : "M") + (i * step).toFixed(1) + " " + (H - 2 - ((v || 0) / max) * (H - 4)).toFixed(1); });
    svg.append(S("path", { d: d + `L${W} ${H}L0 ${H}Z`, class: "o-spark-a" }), S("path", { d, class: "o-spark-l" }));
    const lv = vals[vals.length - 1] || 0;
    svg.append(S("circle", { cx: W, cy: H - 2 - (lv / max) * (H - 4), r: 2, class: "o-spark-d" }));
    return svg;
  };

  P.balanceLine = (ctx, o) => {
    o = o || {};
    const ser = K.balanceSeries().filter((p) => (!o.from || p.d >= o.from) && (!o.to || p.d <= o.to));
    const W = o.w || 900, H = o.h || 220, pad = { l: 48, r: 14, t: 14, b: 26 };
    const svg = S("svg", { viewBox: `0 0 ${W} ${H}`, class: "o-chart", role: "img", "aria-label": "saldo da conta Itaú ao longo do tempo" });
    if (ser.length < 2) { svg.append(S("text", { x: W / 2, y: H / 2, class: "o-axis", "text-anchor": "middle" }, "sem saldos nesse período")); return svg; }
    const t0 = Date.parse(ser[0].d), t1 = Date.parse(ser[ser.length - 1].d);
    const maxV = Math.max(o.floor || 0, ...ser.map((p) => p.v)) * 1.08;
    const x = (d) => pad.l + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / maxV);
    for (let i = 0; i <= 4; i++) { const v = (maxV / 4) * i; svg.append(S("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "o-grid" }), S("text", { x: pad.l - 6, y: y(v) + 3, class: "o-axis", "text-anchor": "end" }, K.S.hide ? "" : K.moneyK(v).replace("R$ ", ""))); }
    let d = ""; ser.forEach((p, i) => { d += (i ? "L" : "M") + x(p.d).toFixed(1) + " " + y(p.v).toFixed(1); });
    svg.append(S("path", { d: d + `L${x(ser[ser.length - 1].d)} ${H - pad.b}L${pad.l} ${H - pad.b}Z`, class: "o-area" }), S("path", { d, class: "o-line" }));
    if (o.floor) { svg.append(S("line", { x1: pad.l, x2: W - pad.r, y1: y(o.floor), y2: y(o.floor), class: "o-floor" }), S("text", { x: W - pad.r, y: y(o.floor) - 4, class: "o-axis floor", "text-anchor": "end" }, "saldo mínimo " + K.moneyK(o.floor))); }
    const years = new Set(ser.map((p) => p.d.slice(0, 4)));
    for (const yy of years) { const dd = yy + "-01-01"; if (dd >= ser[0].d) svg.append(S("text", { x: x(dd), y: H - 8, class: "o-axis", "text-anchor": "middle" }, yy)); }
    if (o.events) for (const e of o.events) {
      if (e.d < ser[0].d || e.d > ser[ser.length - 1].d) continue;
      const g = S("g", { class: "o-ev " + e.k, on: { click: () => o.onEvent && o.onEvent(e) } });
      const cx = x(e.d);
      g.append(S("line", { x1: cx, x2: cx, y1: H - pad.b, y2: H - pad.b - 8 - Math.min(40, Math.abs(e.v) / 400), class: "o-evl" }), S("circle", { cx, cy: H - pad.b - 8 - Math.min(40, Math.abs(e.v) / 400), r: 3.2, class: "o-evd" }), S("title", null, K.dLabel(e.d) + " · " + ({ salario: "salário", aluguel: "aluguel", investido: "foi pra investimentos", voltou: "voltou dos investimentos", grande: "gasto grande" }[e.k]) + " · " + K.money(e.v) + "\n" + e.t.ds));
      svg.append(g);
    }
    if (o.onPick) {
      const hit = S("rect", { x: pad.l, y: pad.t, width: W - pad.l - pad.r, height: H - pad.t - pad.b, class: "o-hit" });
      hit.addEventListener("click", (ev) => { const r = svg.getBoundingClientRect(); const fx = ((ev.clientX - r.left) / r.width) * W; const tt = t0 + ((fx - pad.l) / (W - pad.l - pad.r)) * (t1 - t0); o.onPick(new Date(tt).toISOString().slice(0, 7)); });
      svg.insertBefore(hit, svg.firstChild);
    }
    return svg;
  };

  P.heatmap = (ctx, m, o) => {
    const [y, mo] = m.split("-").map(Number);
    const first = new Date(y, mo - 1, 1).getDay();
    const days = new Date(y, mo, 0).getDate();
    const per = {};
    for (const t of K.txOfMonth(m)) if (t.flow === "gasto") per[+t.d.slice(8)] = (per[+t.d.slice(8)] || 0) + K.spendOf(t);
    const max = Math.max(1, ...Object.values(per));
    const grid = h("div", { class: "o-heat" }, ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => h("div", { class: "o-heat-h" }, d)));
    for (let i = 0; i < first; i++) grid.append(h("div", { class: "o-heat-c empty" }));
    for (let d = 1; d <= days; d++) {
      const v = per[d] || 0;
      const lvl = v ? Math.min(4, 1 + Math.floor((v / max) * 4)) : 0;
      const ds = m + "-" + String(d).padStart(2, "0");
      grid.append(h("button", { type: "button", class: "o-heat-c l" + lvl + (o && o.day === ds ? " cur" : ""), title: K.dLabel(ds) + ": " + K.money(v), on: { click: () => o && o.onDay && o.onDay(ds) } }, h("span", null, d), v ? h("span", { class: "o-heat-v" }, K.moneyK(v).replace("R$ ", "")) : null));
    }
    return grid;
  };

  P.waterfall = (ctx, m, o) => {
    const w = K.waterfall(m);
    if (!w.b) return h("div", { class: "o-empty" }, "sem extrato de " + K.mLong(m) + ": não dá pra fechar o saldo");
    const rows = [{ label: "saldo em " + K.dShort(w.b.openDate), v: w.b.open, total: true }].concat(w.steps).concat([{ label: "saldo em " + K.dShort(w.b.closeDate), v: w.b.close, total: true }]);
    const max = Math.max(...rows.map((r) => Math.abs(r.v)), w.b.open + w.steps.filter((s) => s.v > 0).reduce((a, s) => a + s.v, 0));
    let run = 0;
    const list = h("div", { class: "o-wf" });
    rows.forEach((r, i) => {
      let x0, x1;
      if (r.total) { x0 = 0; x1 = r.v; run = r.v; } else { x0 = run; x1 = run + r.v; run = x1; }
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      const tone = r.total ? "tot" : r.v > 0 ? "up" : FLOWTONE[r.k] || "down";
      list.append(h("button", { type: "button", class: "o-wfrow" + (r.total ? " total" : ""), on: { click: () => !r.total && o && o.onStep && o.onStep(r.k) } },
        h("span", { class: "o-wfl" }, r.label),
        h("span", { class: "o-wfbar" }, h("i", { class: tone, style: { left: (Math.max(0, lo) / max) * 100 + "%", width: Math.max(0.6, ((hi - Math.max(0, lo)) / max) * 100) + "%" } })),
        h("span", { class: "o-num o-wfv " + (r.total ? "" : r.v > 0 ? "pos" : "neg") }, r.total ? K.money(r.v) : K.money(r.v, { sign: true }))));
    });
    list.append(h("div", { class: "o-wfcheck " + (w.residual === 0 ? "ok" : "bad") }, h("span", { class: "o-dot " + (w.residual === 0 ? "ok" : "err") }), w.residual === 0 ? "fecha no centavo com o saldo que o banco imprime" : "não fecha: diferença de " + K.money(w.residual)));
    return list;
  };
  const FLOWTONE = { cripto: "inv", corretora: "inv", conta_sua_saida: "inv", fatura_paga: "card" };

  P.sankey = (ctx, o) => {
    o = o || {};
    const st = o.state || { open: new Set(), from: null, to: null };
    const wrap = h("div", { class: "o-sankey" });
    const draw = () => {
      wrap.textContent = "";
      const rg = K.rangeAgg(st.from, st.to);
      const out = {}, sub = {};
      for (const m of rg.months) { const ag = K.agg(m); for (const [k, v] of Object.entries(ag.byMega)) out[k] = (out[k] || 0) + v; for (const [k, v] of Object.entries(ag.byCat)) sub[k] = (sub[k] || 0) + v; }
      const salario = rg.months.reduce((s2, m) => { const f = K.agg(m).flows; return s2 + (f.salario || 0) + (f.salario_conta_sua || 0); }, 0);
      const outras = rg.entrouP - salario;
      const catSum = Object.values(out).reduce((x, y) => x + y, 0) - rg.vale;
      const terms = [
        { id: "inv", label: rg.investLiq >= 0 ? "investiu" : "voltou dos investimentos", v: rg.investLiq, kind: "inv" },
        { id: "emp", label: rg.emprestLiq >= 0 ? "emprestou" : "te devolveram empréstimos", v: rg.emprestLiq, kind: "inv" },
        { id: "card", label: rg.gastou - catSum >= 0 ? "fatura paga de compras anteriores" : "compras no cartão ainda não pagas", v: rg.gastou - catSum, kind: "exp" },
        { id: "sav", label: rg.saldoVar >= 0 ? "saldo da conta subiu" : "saiu do saldo da conta", v: rg.saldoVar - rg.outrosInt, kind: rg.saldoVar >= 0 ? "sav" : "def" },
        { id: "valesav", label: rg.valeIn - rg.vale >= 0 ? "ficou no saldo do vale" : "saiu do saldo do vale", v: rg.valeIn - rg.vale, kind: rg.valeIn - rg.vale >= 0 ? "sav" : "def" },
      ];
      const left = [{ id: "in:salario", label: "salário", v: salario, kind: "in" }, { id: "in:outras", label: "outras entradas", v: outras, kind: "in" }, { id: "in:rend", label: "rendimento do CDB", v: rg.rendP, kind: "in" }, { id: "in:vale", label: "vale-refeição", v: rg.valeIn, kind: "in" }].filter((n) => n.v > 0.5);
      let right = Object.entries(out).filter(([, v]) => v > 0.5).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ id: "exp:" + k, mega: k, label: K.megaLabel(k), v, kind: K.DARK.includes(k) ? "dark" : "exp" }));
      const negCats = Object.entries(out).filter(([, v]) => v < -0.5).reduce((x, [, v]) => x - v, 0);
      if (negCats) left.push({ id: "in:devol", label: "devoluções de compras", v: negCats, kind: "in" });
      for (const tm of terms) { if (tm.v > 0.5) right.push(tm); else if (tm.v < -0.5) left.push(Object.assign({}, tm, { v: -tm.v, kind: tm.kind === "sav" ? "def" : "in" })); }
      const totalIn = left.reduce((x, n) => x + n.v, 0);
      const totalOut = right.reduce((x, n) => x + n.v, 0);
      const net = rg.saldoVar;
      const thr = 0.012 * Math.max(1, totalIn);
      if (!st.showSmall) {
        const smallR = right.filter((n) => n.mega && n.v < thr && !st.open.has(n.mega));
        if (smallR.length > 1) { right = right.filter((n) => !smallR.includes(n)); right.push({ id: "exp:_small", label: "outros " + K.pl(smallR.length, "grupo"), v: smallR.reduce((x, n) => x + n.v, 0), kind: "exp", small: true }); }
      }
      const leaves = [];
      for (const r of right) if (r.mega && st.open.has(r.mega)) for (const [sk, v] of Object.entries(sub).filter(([sk]) => sk.startsWith(r.mega + "|")).sort((a, b) => b[1] - a[1])) leaves.push({ id: "sub:" + sk, parent: r.id, mega: r.mega, cat: sk.split("|")[1], label: K.catLabel(r.mega, sk.split("|")[1]), v, kind: "sub" });
      const W = 900, colW = 14;
      const tot = Math.max(totalIn, totalOut, 1);
      const Hn = Math.max(320, 22 * Math.max(left.length, right.length, leaves.length) + 40);
      const gap = 6, padT = 10;
      const scale = (Hn - padT * 2 - gap * Math.max(left.length, right.length, leaves.length || 1)) / tot;
      const place = (arr, x) => { let yy = padT; arr.forEach((n) => { n.x = x; n.y = yy; n.h = Math.max(2, n.v * scale); yy += n.h + gap; }); };
      const xs = leaves.length ? [140, 420, 690] : [180, 560, 0];
      place(left, xs[0]);
      const mid = { x: (xs[0] + xs[1]) / 2 + 20, y: padT, h: tot * scale, label: "entrou", v: totalIn };
      place(right, xs[1]);
      if (leaves.length) place(leaves, xs[2]);
      const svg = S("svg", { viewBox: `0 0 ${W} ${Hn}`, class: "o-sk", role: "img", "aria-label": "de onde veio e pra onde foi" });
      const link = (x0, y0, h0, x1, y1, cls, title, onClick) => {
        const c = (x0 + x1) / 2;
        const p = S("path", { d: `M${x0} ${y0}C${c} ${y0} ${c} ${y1} ${x1} ${y1}L${x1} ${y1 + h0}C${c} ${y1 + h0} ${c} ${y0 + h0} ${x0} ${y0 + h0}Z`, class: "o-sk-l " + cls, on: onClick ? { click: onClick } : null }, S("title", null, title));
        svg.append(p);
      };
      let my = mid.y;
      left.forEach((n) => { link(n.x + colW, n.y, n.h, mid.x, my, n.kind, n.label + ": " + K.money(n.v)); my += n.h; });
      my = mid.y;
      right.forEach((n) => { link(mid.x + colW, my, n.h, n.x, n.y, n.kind, n.label + ": " + K.money(n.v), () => { if (n.small) { st.showSmall = true; draw(); } else if (n.mega) { st.open.has(n.mega) ? st.open.delete(n.mega) : st.open.add(n.mega); draw(); } else if (n.kind === "inv" && o.onFlow) o.onFlow(["cripto", "corretora", "conta_sua_saida"]); }); my += n.h; });
      const offs = {};
      leaves.forEach((n) => { const p = right.find((r) => r.id === n.parent); offs[p.id] = offs[p.id] || p.y; link(p.x + colW, offs[p.id], n.h, n.x, n.y, "sub", n.label + ": " + K.money(n.v), () => o.onLeaf && o.onLeaf(n.mega, n.cat)); offs[p.id] += n.h; });
      const node = (n, anchor, lx) => {
        svg.append(S("rect", { x: n.x, y: n.y, width: colW, height: n.h, class: "o-sk-n " + (n.kind || ""), on: { click: () => { if (n.small) { st.showSmall = true; draw(); } else if (n.mega) { st.open.has(n.mega) ? st.open.delete(n.mega) : st.open.add(n.mega); draw(); } else if (n.kind === "sub" && o.onLeaf) o.onLeaf(n.mega, n.cat); } } }));
        svg.append(S("text", { x: lx, y: n.y + n.h / 2 + 4, class: "o-sk-t", "text-anchor": anchor }, n.label + (n.mega && sub ? (st.open.has(n.mega) ? " ▾" : " ▸") : ""), S("tspan", { class: "o-sk-v" }, "  " + K.moneyK(n.v))));
      };
      left.forEach((n) => node(n, "end", n.x - 6));
      svg.append(S("rect", { x: mid.x, y: mid.y, width: colW, height: mid.h, class: "o-sk-n mid" }));
      right.forEach((n) => node(n, leaves.length ? "end" : "start", leaves.length ? n.x - 6 : n.x + colW + 6));
      leaves.forEach((n) => node(n, "start", n.x + colW + 6));
      wrap.append(h("div", { class: "o-scrollx" }, svg));
      wrap.append(h("div", { class: "o-sk-foot o-small o-dim" }, "esquerda: de onde veio · direita: pra onde foi (cartão pela data da compra) · clique num grupo pra abrir · clique numa categoria pra ver os lançamentos ",
        P.btn("abrir tudo", () => { Object.keys(out).forEach((k) => st.open.add(k)); draw(); }, "ghost sm"), P.btn("fechar tudo", () => { st.open.clear(); st.showSmall = false; draw(); }, "ghost sm")));
      wrap.totals = { totalIn, totalOut, net };
    };
    draw();
    wrap.redraw = draw;
    wrap.setRange = (f, t) => { st.from = f; st.to = t; draw(); };
    return wrap;
  };

  P.rangePlayer = (ctx, o) => {
    const ms = K.months();
    const st = o.state || { lo: Math.max(0, ms.length - 3), hi: ms.length - 1, playing: false, speed: 800, mode: "window", loop: true };
    let timer = null;
    const el = h("div", { class: "o-player" });
    const draw = () => {
      el.textContent = "";
      const lo = h("input", { type: "range", min: 0, max: ms.length - 1, value: st.lo, "aria-label": "de", on: { input: (e) => { st.lo = Math.min(+e.target.value, st.hi); fire(); } } });
      const hi = h("input", { type: "range", min: 0, max: ms.length - 1, value: st.hi, "aria-label": "até", on: { input: (e) => { st.hi = Math.max(+e.target.value, st.lo); fire(); } } });
      el.append(
        h("div", { class: "o-player-c" },
          h("button", { type: "button", class: "o-iconbtn", "aria-label": st.playing ? "pausar" : "tocar", on: { click: () => { st.playing ? stop() : play(); draw(); } } }, P.icon(st.playing ? "pause" : "play")),
          h("button", { type: "button", class: "o-iconbtn", "aria-label": "voltar um mês", on: { click: () => step(-1) } }, P.icon("prev")),
          h("button", { type: "button", class: "o-iconbtn", "aria-label": "avançar um mês", on: { click: () => step(1) } }, P.icon("next")),
          h("select", { "aria-label": "velocidade", disabled: st.playing, on: { change: (e) => (st.speed = +e.target.value) } }, [[1500, "lenta"], [800, "média"], [350, "rápida"], [120, "muito rápida"]].map(([v, l]) => h("option", { value: v, selected: st.speed === v }, l))),
          h("select", { "aria-label": "modo", disabled: st.playing, on: { change: (e) => (st.mode = e.target.value) } }, [["window", "período fixo"], ["expand", "acumulado"]].map(([v, l]) => h("option", { value: v, selected: st.mode === v }, l))),
          h("label", { class: "o-inline" }, h("input", { type: "checkbox", checked: st.loop, on: { change: (e) => (st.loop = e.target.checked) } }), " repetir"),
          h("span", { class: "o-num o-player-r" }, K.mLabel(ms[st.lo]) + " → " + K.mLabel(ms[st.hi]))),
        h("div", { class: "o-player-t" }, h("label", { class: "o-player-s" }, h("span", { class: "o-flabel" }, "de"), lo), h("label", { class: "o-player-s" }, h("span", { class: "o-flabel" }, "até"), hi)));
    };
    const fire = () => { el.querySelector(".o-player-r") && (el.querySelector(".o-player-r").textContent = K.mLabel(ms[st.lo]) + " → " + K.mLabel(ms[st.hi])); o.onRange(ms[st.lo] + "-01", K.monthEnd(ms[st.hi])); };
    const step = (d) => { const span = st.hi - st.lo; if (st.hi + d > ms.length - 1 || st.lo + d < 0) { if (st.loop && d > 0) { st.hi = span; st.lo = 0; if (st.mode === "expand") st.lo = 0; } else return false; } else { st.hi += d; if (st.mode === "window") st.lo += d; } draw(); fire(); return true; };
    const play = () => { st.playing = true; if (st.mode === "expand") { st.lo = 0; st.hi = Math.min(st.hi, 2); } timer = setInterval(() => { if (!step(1)) stop(); }, st.speed); };
    const stop = () => { st.playing = false; clearInterval(timer); timer = null; draw(); };
    draw();
    el.teardown = () => { clearInterval(timer); timer = null; st.playing = false; };
    return el;
  };

  P.filterBar = (ctx, F, onChange, o) => {
    o = o || {};
    const wrap = h("div", { class: "o-fbar" + (o.compact ? " compact" : "") });
    const setP = (k) => { F.preset = k; if (k !== "custom") { const r = K.presetRange(k, K.S.month); F.from = r.from; F.to = r.to; } onChange(); };
    const chips = (list, key, label) => h("div", { class: "o-fgroup" }, h("span", { class: "o-flabel" }, label), list.map(([v, l]) => h("button", { type: "button", class: "o-fchip" + ((F[key] || []).includes(v) ? " on" : ""), on: { click: () => { const a = F[key] = F[key] || []; const i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); onChange(); } } }, l)));
    const q = h("input", { type: "search", id: (o.id || "f") + "-q", placeholder: "buscar descrição ou categoria…", value: F.q || "", "aria-label": "buscar", on: { input: (e) => { F.q = e.target.value; clearTimeout(wrap.t); wrap.t = setTimeout(onChange, 220); } } });
    wrap.q = q;
    const viewName = h("input", { placeholder: "nome da visão", "aria-label": "nome da visão", class: "o-viewname" });
    wrap.append(
      h("div", { class: "o-fgroup" }, h("span", { class: "o-flabel" }, "período"), K.PRESETS.map((p) => h("button", { type: "button", class: "o-fchip" + (F.preset === p.k ? " on" : ""), on: { click: () => setP(p.k) } }, p.label)),
        F.preset === "custom" ? h("span", { class: "o-dates" }, h("input", { type: "date", value: F.from || "", "aria-label": "de", on: { change: (e) => { F.from = e.target.value; onChange(); } } }), "→", h("input", { type: "date", value: F.to || "", "aria-label": "até", on: { change: (e) => { F.to = e.target.value; onChange(); } } })) : null,
        h("span", { class: "o-dim o-small o-fnote" }, F.preset === "custom" ? "" : K.presetRange(F.preset, K.S.month).label + (K.latestDate() ? " · último dado: " + K.dLabel(K.latestDate()) : ""))),
      o.noSearch ? null : h("div", { class: "o-fgroup grow" }, q),
      chips([["conta", "conta corrente"], ["cartao", "cartão"], ["vale", "vale-refeição"]], "acc", "conta"),
      o.flows ? chips([["gasto", "gastos"], ["salario", "salário"], ["renda_outra", "outras entradas"], ["rendimento", "rendimento"], ["cripto", "cripto"], ["corretora", "corretora"], ["conta_sua_saida", "pra sua conta em outro banco"], ["conta_sua_entrada", "da sua conta em outro banco"], ["voltou", "voltou dos investimentos"], ["emprestou", "emprestou"], ["devolveram", "te devolveram"], ["fatura_paga", "fatura paga"]], "flows", "fluxo") : null,
      o.megas === false ? null : h("div", { class: "o-fgroup" }, h("span", { class: "o-flabel" }, "grupo"), h("select", { "aria-label": "grupo", on: { change: (e) => { F.megas = e.target.value ? [e.target.value] : []; onChange(); } } }, h("option", { value: "" }, "todos"), [...new Set(K.TX.map((t) => t.m))].sort().map((m) => h("option", { value: m, selected: (F.megas || [])[0] === m }, K.megaLabel(m))))),
      h("label", { class: "o-inline" }, h("input", { type: "checkbox", checked: !!F.internal, on: { change: (e) => { F.internal = e.target.checked; onChange(); } } }), " mostrar transferências entre suas contas e pagamentos de fatura"),
      h("label", { class: "o-inline" }, h("input", { type: "checkbox", checked: !!F.sweep, on: { change: (e) => { F.sweep = e.target.checked; onChange(); } } }), " mostrar o vai-e-vem automático do CDB"),
      o.compare ? h("label", { class: "o-inline" }, "comparar com ", h("select", { on: { change: (e) => { F.compare = e.target.value; onChange(); } } }, [["none", "—"], ["prev", "período anterior"], ["yoy", "mesmo período do ano anterior"]].map(([v, l]) => h("option", { value: v, selected: F.compare === v }, l)))) : null,
      o.views === false ? null : h("div", { class: "o-fgroup o-views" },
        h("select", { "aria-label": "visões salvas", on: { change: (e) => { const v = K.S.views.find((x) => x.name === e.target.value); if (v) { Object.assign(F, JSON.parse(v.F)); onChange(); } } } }, h("option", { value: "" }, "visões salvas (" + K.S.views.length + ")"), K.S.views.map((v) => h("option", { value: v.name }, v.name))),
        viewName, P.btn("salvar visão", () => { if (!viewName.value) { P.toast(ctx, "dê um nome pra visão", "warn"); return; } K.views.save({ name: viewName.value, F: JSON.stringify(F) }); P.toast(ctx, "visão “" + viewName.value + "” salva neste navegador"); }, "ghost sm"),
        K.S.views.length ? P.btn("apagar última", () => { const v = K.S.views[K.S.views.length - 1]; K.views.del(v.name); P.toast(ctx, "apagada: " + v.name); }, "ghost sm") : null,
        P.btn("limpar filtros", () => { for (const k of ["q", "acc", "megas", "cats", "flows", "dark", "rule", "src"]) delete F[k]; F.internal = false; F.sweep = false; setP("mes"); }, "ghost sm")));
    return wrap;
  };

  P.csvBox = (ctx, txs) => {
    const csv = K.csv(txs);
    const ta = h("textarea", { class: "o-csv", rows: 6, readonly: true, "aria-label": "CSV" }, csv.split("\n").slice(0, 40).join("\n") + (txs.length > 39 ? "\n…" : ""));
    return h("div", { class: "o-csvbox" },
      h("div", { class: "o-row" }, h("b", null, K.pl(txs.length, "linha") + ", exatamente o que está na tela"),
        P.btn(h("span", null, P.icon("dl"), " baixar .csv"), () => { const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); const a = h("a", { href: url, download: "ofin-" + K.S.today + ".csv" }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }, ""),
        P.btn(h("span", null, P.icon("copy"), " copiar"), () => { const done = () => P.toast(ctx, "CSV copiado"); try { navigator.clipboard.writeText(csv).then(done, () => { ta.select(); P.toast(ctx, "selecionei o texto: ctrl+c", "warn"); }); } catch (e) { ta.select(); } }, "ghost")),
      ta);
  };

  P.keys = (ctx, map) => {
    const onKey = (e) => {
      if (!ctx.active()) return;
      if (e.target.matches && e.target.matches("input,textarea,select")) { if (e.key === "Escape") e.target.blur(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = (ctx.kbuf ? ctx.kbuf + " " : "") + e.key;
      if (map[k]) { e.preventDefault(); ctx.kbuf = ""; map[k](); return; }
      if (map[e.key]) { e.preventDefault(); ctx.kbuf = ""; map[e.key](); return; }
      if (Object.keys(map).some((x) => x.startsWith(e.key + " "))) { ctx.kbuf = e.key; clearTimeout(ctx.kt); ctx.kt = setTimeout(() => (ctx.kbuf = ""), 1200); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  };

  P.monthSelect = (ctx, onPick, o) => {
    const ms = K.months().slice().reverse();
    return h("select", { class: "o-msel", "aria-label": "mês", on: { change: (e) => onPick(e.target.value) } }, ms.map((m) => { const c = K.monthCov(m); return h("option", { value: m, selected: m === K.S.month }, K.mLong(m) + (c && !c.complete ? " · incompleto" : "")); }));
  };

  P.hideBtn = (ctx) => h("button", { type: "button", class: "o-iconbtn", title: K.S.hide ? "mostrar valores" : "ocultar valores (modo discreto)", "aria-label": "ocultar valores", on: { click: () => { K.S.hide = !K.S.hide; try { localStorage.setItem("ofin:hide", K.S.hide ? "1" : "0"); } catch (e) {} K.emit("hide"); } } }, P.icon(K.S.hide ? "eyeoff" : "eye"));

  P.planBox = (ctx, m, o) => {
    const a = K.agg(m), b = K.balance(m), pl = K.S.plan;
    const rent = -K.txOfComp(m).filter((t) => t.m === "moradia" && t.c === "aluguel").reduce((s, t) => s + t.a, 0);
    const guardado = b && b.open != null ? b.close - b.open : null;
    const rows = [
      { k: "btc", label: "investimentos (cripto, corretora, outro banco)", plan: pl.btc, real: a.investLiq, note: "o que foi pra investimentos menos o que voltou" },
      { k: "cdb", label: "CDB", plan: pl.cdb, real: guardado, note: "quanto o saldo do Itaú mudou no mês" },
      { k: "rent", label: "aluguel", plan: pl.rent, real: rent, note: rent ? "o aluguel deste mês, mesmo se pago adiantado no fim do mês anterior" : "nenhum aluguel deste mês passou pelo Itaú", inv: true },
    ];
    const bar = (real, plan, ok, cls) => h("div", { class: "o-planbar" }, plan ? [h("i", { class: cls || (ok ? "ok" : "warn"), style: { width: Math.min(100, (Math.max(0, real || 0) / plan) * 100 / 1.4) + "%" } }), h("span", { class: "o-planmark", style: { left: 100 / 1.4 + "%" } })] : null);
    const val = (real, plan, cls) => h("div", { class: "o-num o-planv " + (cls || "") }, K.moneyK(real), h("span", { class: "o-dim" }, plan ? " / " + K.moneyK(plan) : " · sem meta"));
    const floorOk = b && pl.floor ? b.close >= pl.floor : null;
    const back = a.voltou + a.ambIn;
    return h("div", { class: "o-plan" },
      rows.map((r) => {
        const ok = r.plan ? (r.inv ? (r.real || 0) <= r.plan * 1.05 : (r.real || 0) >= r.plan * 0.95) : true;
        return h("div", { class: "o-planrow" }, h("div", { class: "o-planl" }, h("b", null, r.label), h("span", { class: "o-dim o-small" }, r.note)), bar(r.real, r.plan, ok), val(r.real, r.plan));
      }),
      o && o.latest ? P.cashRow(ctx, bar, val) : h("div", { class: "o-planrow" }, h("div", { class: "o-planl" }, h("b", null, "saldo mínimo"), h("span", { class: "o-dim o-small" }, pl.floor ? "saldo do Itaú no fim do mês; meta: nunca abaixo de " + K.moneyK(pl.floor) : "saldo do Itaú no fim do mês")),
        bar(b ? b.close : 0, pl.floor, floorOk, floorOk === false ? "err" : "ok"), val(b ? b.close : null, pl.floor, floorOk === false ? "neg" : "")),
      back > 0 ? h("div", { class: "o-alert warn" }, K.moneyK(back) + " voltaram dos investimentos este mês.") : h("div", { class: "o-alert ok" }, "nada voltou dos investimentos este mês."),
      [pl.cdb, pl.btc, pl.rent, pl.floor].some((x) => x == null) ? h("div", { class: "o-dim o-small" }, "metas sem valor ficam sem barra: defina em 'editar metas'.") : null);
  };

  const SRC_NAME = { btg: "BTG", itau: "Itaú", nubank: "Nubank", inter: "Inter", xp: "XP", binance: "Binance", rico: "Rico", c6: "C6" };
  const srcName = (x) => SRC_NAME[x] || String(x || "").toUpperCase();
  P.cashRow = (ctx, bar, val) => {
    const pl = K.S.plan;
    const exM = [...K.coverage().ex.keys()].sort().pop();
    const b = exM ? K.balance(exM) : null;
    const itau = b && b.close != null ? b.close : null;
    const snaps = K.S.snaps || [];
    const total = (itau || 0) + snaps.reduce((x, sn) => x + sn.v, 0);
    const parts = (itau != null ? [K.moneyK(itau) + " no Itaú (extrato de " + K.dShort(b.closeDate) + ")"] : []).concat(snaps.map((sn) => K.moneyK(sn.v) + " no " + (sn.asset ? sn.asset + " do " : "") + srcName(sn.source) + " (você informou em " + K.dShort(sn.d) + ")"));
    const ok = pl.floor ? total >= pl.floor : null;
    const cur = snaps.find((x) => x.source === "btg") || { source: "btg", asset: "CDB", v: null };
    const vIn = h("input", { type: "number", step: "0.01", min: "0", value: cur.v != null && !K.S.hide ? cur.v.toFixed(2) : "", placeholder: "valor", "aria-label": "valor no BTG" });
    const dIn = h("input", { type: "date", value: K.S.today, "aria-label": "data do valor" });
    const saveSnap = P.btn("salvar", async () => {
      const v = vIn.value.trim();
      if (v === "" || !(+v >= 0)) { P.toast(ctx, "escreva quanto tem no BTG", "warn"); vIn.focus(); return; }
      if (!dIn.value) { P.toast(ctx, "escolha a data", "warn"); dIn.focus(); return; }
      const r = await K.saveSnapshot({ source: cur.source, asset: cur.asset, value_brl: v, taken_at: dIn.value });
      r.ok ? P.toast(ctx, "saldo do BTG atualizado") : P.toast(ctx, r.why, "err");
    }, "sm", { disabled: K.S.lock, title: K.S.lock ? "somente leitura" : null });
    return h("div", { class: "o-cash" },
      h("div", { class: "o-planrow" }, h("div", { class: "o-planl" }, h("b", null, "dinheiro disponível"), h("span", { class: "o-dim o-small" }, (parts.length ? parts.join(" + ") + (parts.length > 1 ? " = " + K.moneyK(total) : "") : "sem extrato") + (pl.floor ? " · saldo mínimo " + K.moneyK(pl.floor) : ""))),
        bar(total, pl.floor, ok, ok === false ? "err" : "ok"), val(total, pl.floor, ok === false ? "neg" : "")),
      h("details", { class: "o-snapedit" }, h("summary", null, "atualizar BTG"),
        h("div", { class: "o-row" }, h("label", { class: "o-inline o-small" }, "valor R$ ", vIn), h("label", { class: "o-inline o-small" }, "em ", dIn), saveSnap)));
  };

  P.planSettings = (ctx) => {
    const pl = K.S.plan;
    const f = (k, l) => h("label", null, l, h("input", { type: "number", value: pl[k] == null ? "" : pl[k], step: 100, min: 0, placeholder: "sem meta", on: { change: async (e) => { const v = e.target.value === "" ? null : +e.target.value; const r = await K.savePlan({ [k]: v }); r.ok ? P.toast(ctx, "meta salva") : P.toast(ctx, r.why, "err"); } } }));
    return h("div", { class: "o-row o-plansettings" }, f("btc", "investir por mês"), f("cdb", "CDB por mês"), f("rent", "aluguel"), f("floor", "saldo mínimo"), f("fireMonthly", "custo de vida por mês (FIRE)"), K.S.lock ? P.lockNote() : null);
  };

  P.fire = (ctx) => {
    const pl = K.S.plan;
    const target = pl.fireMonthly ? pl.fireMonthly * 12 * 25 : null;
    const y = K.latestMonth() ? K.latestMonth().slice(0, 4) : "";
    const ms = K.months().filter((m) => m.startsWith(y));
    let aporte = 0; for (const m of ms) aporte += K.agg(m).aporteLiq;
    const planned = pl.cdb != null && pl.btc != null ? (pl.cdb + pl.btc) * ms.length : null;
    return h("div", { class: "o-fire" },
      h("div", { class: "o-kpis tight" },
        P.kpi({ label: "alvo FIRE (25× o custo anual)", value: target ? K.moneyK(target) : "sem meta", sub: pl.fireMonthly ? K.moneyK(pl.fireMonthly) + "/mês × 12 × 25 · regra dos 4%" : "defina o custo de vida mensal" }),
        P.kpi({ label: "aporte líquido em " + y, value: K.moneyK(aporte), tone: planned == null || aporte >= planned ? "pos" : "warn", sub: (planned != null ? "plano: " + K.moneyK(planned) + " (" + ms.length + " meses) · " : "") + "enviado menos o que voltou" }),
        P.kpi({ label: "patrimônio", value: "não somamos", sub: "um total nunca é completo nem atual, então mente" })));
  };

  P.habitLens = (ctx, months) => {
    const totals = {};
    for (const m of months) for (const [k, v] of Object.entries(K.agg(m).byCat)) totals[k] = (totals[k] || 0) + v;
    const rows = Object.entries(totals).map(([k, v]) => ({ k, v, mo: v / Math.max(1, months.length) })).sort((a, b) => b.v - a.v).slice(0, 8);
    return h("div", { class: "o-habit" }, h("div", { class: "o-dim o-small" }, "custo de um hábito em patrimônio necessário: gasto anual × 25"),
      rows.map((r) => { const [mg, c] = r.k.split("|"); return h("div", { class: "o-habitrow" }, h("span", { class: "grow" }, K.catLabel(mg, c)), h("span", { class: "o-num o-dim" }, K.moneyK(r.mo) + "/mês"), h("span", { class: "o-num" }, "= " + K.moneyK(r.mo * 12 * 25) + " de patrimônio")); }));
  };

  P.empty = (ctx, title, sub) => h("div", { class: "o-emptystate" }, h("div", { class: "o-empty-t" }, title), sub ? h("div", { class: "o-dim" }, sub) : null, P.pendingBox(ctx, {}));
  P.error = (msg) => h("div", { class: "o-emptystate" }, h("div", { class: "o-empty-t" }, "não deu pra carregar"), h("div", { class: "o-dim" }, msg), h("a", { class: "o-btn", href: "/login" }, "entrar"));
})();

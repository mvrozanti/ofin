# What the old UI did (checklist for the rebuild)

Taken from `static/app.js`, `parts.js`, `kernel.js` and `routes/app.py` before the
React rebuild. Every line is either carried over (and where it lives now) or
dropped on purpose (and why). Ticked = present in the new app; the unit that holds it is in parentheses.

## Numbers (kernel)
- [x] Classification: rules by priority, overrides, `flow`/`flowP`, sweep, loans
- [x] Reversal pairing (EST PIX, devolução pix out), card-payment pairing
- [x] Salary by PIX from own account (`salario_conta_sua`)
- [x] Refund matching (card and bank), IOF refunds, refunds booked in the purchase's month
- [x] Rent paid on day ≥ 25 counts toward next month (`cm`)
- [x] Month equation: entrou = gastou + investiu + emprestou + saldo (reconciles to the cent)
- [x] Coverage (extrato + 2 faturas per month), pending downloads, confidence level
- [x] Document reconciliation (extrato, fatura, Swile)
- [x] Waterfall (balance open → close), balance series, loans open per person
- [x] Range aggregate (any period), byMega/byCat (card by purchase date)

## Month sheet → question units
- [x] (o mês fechou bem?) Verdict sentence (sobrou X, % of income, vs 12-month average, invested, balance change)
- [x] Equation tiles with ⓘ "como é calculado" and click-through to the transactions
- [x] Alerts: early rent, salary by PIX, money from own account
- [x] (o que falta fazer?) "Pede sua atenção" inbox (uncategorized, docs that don't reconcile, downloads)
- [x] Waterfall "pra onde foi o dinheiro da conta"
- [x] (estou no plano?) Plan box (investimentos, CDB, aluguel, saldo mínimo, dinheiro disponível + BTG update), edit goals
- [x] Paychecks of the month (invested/spent in the 5 days after)
- [x] (posso confiar nos números?) Close the month checklist (docs, categories, reconciles, balance) + close/reopen
- [x] (pra onde foi o dinheiro?) Categories wall → one bar per group with its 12-month average marked, the 1.5× and over-budget flags; a group opens into 24 months of bars, its categories, top merchants, habit cost, how many rules feed it and its budget (the per-group sparklines became the 24-month bars)
- [x] (em que dias eu gasto?) Day heatmap of the month
- [x] Documents of the month
- [x] (como está o saldo?) Balance line, 24 months, with salary/investment events
- [x] Month rail (sobrou per month, status) → the month picker on every unit, and 'mês a mês' on 'o mês fechou bem?'

## Other screens
- [x] Lançamentos: filter bar (period presets, search, account, flow, group, internal, sweep), saved views, pivot group × month with clickable cells, sortable paged table, j/k/c/x/e keys, CSV copy/download, bulk bar
- [x] Drawer: amount, fx, source document, "conta como", why (manual/rule/auto), group + category edit, internal toggle, once vs rule (with live preview and conflicts), note, loan mark, "não era salário", undo manual
- [x] Fluxo → unit 'de onde veio e pra onde foi?': sankey for any period, the period's equation in the answer, 24-month bars with savings rate
- [x] Documentos: coverage matrix, pending box with how-to, reconcile wall, doc list with filters, doc detail (PDF summary, sums vs printed, its transactions, raw text)
- [x] Regras: new rule with preview, search/group/problem filters, duplicates, shadowed, enable/disable, edit, delete with confirm, reapply all
- [x] Ask bar (regex intents) → Pergunte (Claude writes SQL, the page runs it); its canned intents are now units
- [x] Hide values (discreet mode), read-only lock note, logout link
- [x] Old URLs keep working (`/m/<month>`, `/lancamentos`, `/documentos/<id>`, `/regras`, legacy 308s)

## Dropped on purpose
- `P.fire`, `P.habitLens`: dead code; summed net worth is vetoed.
- Range player animation: the sankey takes any range from the period picker instead.

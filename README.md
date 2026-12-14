# ofin

Personal finance for one person, built from the PDFs the bank already gives you: the Itaú
statement (extrato), the credit card bills (faturas) and the Swile meal-card statement. It runs
at https://ofin.mvr.ac behind Authelia.

The page is organised like Chess Lens: a short sidebar, and a **Perguntas** tab where each
question is one unit with one answer. Every unit shows the answer in a sentence, the number
with its unit and what it is based on, a chart, an ⓘ saying how it is computed, and three
views: the answer, month by month, and the transactions that make the number.

| Section | What it is |
|---|---|
| Perguntas | 15 questions: did the month close well, where the money went, am I on plan, can I trust the numbers, what is left to do, cost of living, savings rate, what repeats every month, who owes me, … |
| Pergunte | Ask in Portuguese. The desktop's Claude writes SQL, the page runs it on its own copy of the data and Claude words the answer. |
| Lançamentos | Every transaction, with filters, saved views, CSV, bulk categorisation and the drawer that explains and edits one. |
| Dados | Which PDFs are in, which are missing, whether each one adds up to what it prints, and the category rules. |
| SQL | A read-only notebook over the same tables Pergunte uses. |

## How it fits together

```
~/Documents/fin/*.pdf ──scripts/sync-import.sh──► parsers ──► Postgres (VPS)
                                                                 │
                                         GET /api/bundle (everything, one JSON)
                                                                 │
web/ (React)  kernel/kernel.ts classifies every transaction and computes the months
              ├─ Perguntas, Lançamentos, Dados read the kernel
              └─ SQL and Pergunte query sql/db.ts: SQLite (WASM) built in the page from the kernel
                                     │
              POST /api/ask ──► routes/ask.py ──► ofin-ask on the desktop (tailnet) ──► claude -p
```

The numbers live in one place, `web/src/kernel/kernel.ts`. It is a line-for-line port of the
earlier browser kernel, and `web/test/golden.test.ts` runs both on the same data and fails on any
difference. Money figures shown next to the bank balance come from the extrato's cash and close to
the cent with the balance the bank prints; the card is counted by purchase date only in views
that say so. There is no summed net worth on purpose: it can never be complete, so it would lie.

## Layout

```
src/ofin/            FastAPI app: the JSON API, the importers and the rules engine
  parsers/           Itaú extrato and fatura, Swile; categorisation rules
  routes/app.py      /api/bundle and every write; serves the built page
  routes/ask.py      Pergunte's two prompts (write the SQL, word the answer)
  static/            theme.css, theme.js, components.css: the shared mvr.ac look, verbatim
  webdist/           the built page (git-ignored; the Dockerfile builds it)
web/                 the page: Vite + React + TypeScript
  src/kernel/        the numbers
  src/questions/     the Perguntas units (registry.tsx) and their pieces
  test/              golden test against the old kernel, made-up fixture data
deploy/desktop/      ofin-ask, the Claude end of Pergunte (see its README)
scripts/             sync-import.sh (PDFs → VPS → DB), audit.py
```

## Run it

Look at the page on made-up data, no backend needed:

```bash
cd web && npm ci && OFIN_FIXTURE=1 npm run dev
```

Checks:

```bash
cd web && npm run check && npm test     # types, and the kernel against the old one
python -m pytest                        # parsers, rules, routes
```

Against a real database, run uvicorn on :8080 and `cd web && npm run dev` (it proxies `/api`).
`npm run build` writes the page into `src/ofin/webdist`, which FastAPI serves.

## Deploy

`nix/hosts/mandragora-vps/compose/ofin/deploy.sh` in the mandragora repo: it rsyncs this repo to
the VPS, builds the image (the Dockerfile builds the page first) and restarts the container.
New statements: save the PDFs in `~/Documents/fin/` and run `bash scripts/sync-import.sh`.

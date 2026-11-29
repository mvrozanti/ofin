# Runbook — aquisição mensal de dados

Passo a passo para alimentar o ofin. Preencher os `TODO` em sessão
colaborativa (screenshots bem-vindos — colar no chat e o agente
transcreve os passos aqui).

## Cadência

- A unidade de análise é o **mês completo**: para cada mês fechado, o ofin
  precisa do **extrato E da fatura** daquele mês, juntos. Um sem o outro
  deixa o mês incompleto.
- Baixar **extrato + fatura** de cada mês fechado que ainda não está no
  ofin. Os dois devem cobrir **os mesmos meses** — se o extrato avançou
  até o mês M, a fatura precisa chegar até M também (ambos inclusive).
- Extrato sai do **site** (Extrato Mensal Consolidado); fatura sai do
  **app** (ver seções abaixo).
- Dia sugerido: dia 05, quando extrato+fatura do mês anterior já fecharam.
- Tempo estimado total: ~15 min.

---

## Itaú — extrato mensal consolidado (PDF)

Este é o arquivo que o parser do ofin entende — o **extrato consolidado**,
NÃO a lista de "últimos lançamentos" da home. Conta: ag 0428 / c/c 17236-5
(Uniclass, pessoa física).

### Onde conseguir (site — internet banking PF)
1. Entrar em https://internetpf5.itau.com.br (bankline / GRIPNET).
2. Na página inicial ("Esta é sua página inicial"), olhar o box **documentos**
   no canto **inferior direito** (fica ao lado da aba "comprovantes", logo
   abaixo de "ocultar informes").
3. Clicar em **Extrato mensal consolidado**.
4. Selecionar o mês fechado desejado → baixar o PDF.

No mesmo box **documentos** ficam também:
- **Fatura de cartão de crédito** → o outro PDF que o ofin importa (ver abaixo).
- **Informe de rendimentos** → anual, não usado no import.

### O que fazer com o arquivo
1. Salvar em `~/Documents/fin/` como `Extrato Mensal_<Mês><Ano>.pdf`
   (ex.: `Extrato Mensal_Outubro2026.pdf`).
2. Rodar `bash ~/Projects/ofin/scripts/sync-import.sh` — faz rsync para a
   VPS e importa no ofin (idempotente: deduplica por sha256, só meses
   novos entram).
3. Conferir avisos em `/documents`. O parser extrai transações + saldos de
   CDB sozinho — nada de digitação manual.

---

## Itaú — fatura do cartão (PDF)

### Onde conseguir
- **Site (internet banking):** mesmo box **documentos** da home (canto
  inferior direito) → **Fatura de cartão de crédito** → selecionar a fatura
  fechada → baixar PDF.
- **App do Itaú (celular):** **Cartões → Acessar faturas** → selecionar a
  fatura → baixar/compartilhar o PDF.

### O que fazer com o arquivo
1. Salvar em `~/Documents/fin/` como `Fatura_Itau_*.pdf` (o nome com
   timestamp de download serve; o parser identifica o período).
2. Rodar `bash ~/Projects/ofin/scripts/sync-import.sh`.
3. Conferir avisos em `/documents`. Nada manual.

---

## Binance — snapshot de saldo

### Onde conseguir
- App Binance → Carteira → Visão geral → valor estimado total.

### Passos
1. TODO(screenshot): onde ler o "valor estimado" em BRL (ou USD +
   conversão).
2. Registrar em `/savings` → "registrar snapshot": source=`binance`,
   valor R$ total. Opcional: uma linha por ativo relevante
   (asset=BTC, qtd, valor).

### O que anotar
- Valor total BRL da carteira no dia. Precisão de centavos é
  irrelevante — é foto de patrimônio, não contabilidade.

---

## BTG — snapshot de saldo

### Onde conseguir
- TODO: app BTG → onde fica o saldo total (conta + investimentos).

### Passos
1. TODO(screenshot).
2. Registrar em `/savings`: source=`btg`, valor R$ total.

### O que anotar
- Saldo total BRL. Se um dia quisermos nível-transação: BTG exporta
  extrato? TODO investigar.

---

## BTC (carteira fria)

### Onde conseguir
- TODO: endereço/xpub da carteira → saldo via explorador (ex.
  mempool.space) → cotação BRL do dia.

### Passos
1. TODO: link direto do explorador com o endereço.
2. Registrar em `/savings`: source=`btc`, asset=`BTC`, qtd em BTC,
   valor R$ convertido.

### O que anotar
- Quantidade BTC (muda raramente) + valor BRL do dia.

---

## Empréstimos com amigos

- Na hora que emprestar/receber: `/savings` → "registrar empréstimo".
- Se o empréstimo saiu como PIX já importado: abrir a transação em
  `/transactions` → drawer → "registrar como empréstimo" (pré-preenche).
- Pagamento parcial: botão "+ pagamento" na linha do empréstimo.

---

## Registro no ofin

1. PDFs (extrato + fatura) → colocar em `~/Documents/fin/` e rodar
   `bash ~/Projects/ofin/scripts/sync-import.sh` (um único comando importa
   tudo que é novo; conferir warnings em `/documents`).
2. Snapshots + empréstimos → `/savings`.
3. Depois de importar: conferir o card "matéria escura" no dashboard —
   se subiu, triar em `/transactions` (chip "matéria escura", drawer,
   criar regra ou override).

## Verificação

- Dashboard: patrimônio total bate com a intuição?
- Matéria escura ≈ 0?
- Sankey do mês: alguma categoria estranha?

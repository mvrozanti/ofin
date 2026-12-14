# Runbook — aquisição mensal de dados

Passo a passo para alimentar o ofin. Preencher os `TODO` em sessão
colaborativa (screenshots bem-vindos — colar no chat e o agente
transcreve os passos aqui).

## Cadência

- A unidade de análise é o **mês completo**. O mês M só está completo com
  **três** PDFs:
  1. o **extrato de M**;
  2. a **fatura que fecha em M** (fechamento ~dia 14: traz as compras de
     ~13/(M−1) a ~12/M);
  3. a **fatura que fecha em M+1** (traz as compras de ~13/M ao fim de M).

  Ou seja: para fechar **outubro**, é preciso a fatura que fecha em
  **novembro**. Extrato e fatura **não** cobrem os mesmos meses: a fatura
  tem que ir **um mês além** do extrato.
- **Não adivinhar.** Rodar `bash ~/Projects/ofin/scripts/sync-import.sh`:
  no fim ele imprime a cobertura (mês a mês, o que falta) e a lista
  **"baixar agora"** — os PDFs que já fecharam e ainda não estão no ofin.
  Baixar exatamente esses e rodar de novo até a lista ficar vazia.
- Extrato sai do **site** (Extrato Mensal Consolidado); fatura sai do
  **app** (ver seções abaixo).
- Dia sugerido: dia 15, quando o extrato do mês anterior e a fatura que
  fechou no dia 14 já estão disponíveis.
- Tempo estimado total: ~15 min.

### Rebaixar um PDF que já foi importado

Pode. Um PDF baixado de novo tem **outro hash** (o arquivo muda a cada
download), mas o importador reconhece o mesmo período: mesmo tipo + mesma
conta + mesmo mês, com os mesmos totais → **"duplicado (ignorado)"**. Se o
período bate mas os totais diferem → **"CONFLITO"**, o sync para com erro e
nada é gravado; resolver antes de seguir. O banco também tem um índice
único por (tipo, conta, mês) — um mês nunca entra duas vezes.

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
   VPS, importa no ofin (idempotente: mesmo arquivo ou mesmo período já
   importado é ignorado), imprime a cobertura e roda a auditoria.
3. Conferir avisos em `/documents`. O parser extrai transações + saldos de
   CDB sozinho — nada de digitação manual.

---

## Itaú — fatura do cartão (PDF)

### Onde conseguir
- **Site (internet banking):** mesmo box **documentos** da home (canto
  inferior direito) → **Fatura de cartão de crédito** → selecionar a fatura
  fechada → baixar PDF.
- **App do Itaú (celular):** **Cartões → Acessar faturas** → selecionar a
  fatura → baixar/compartilhar o PDF. (Caminho em uso.)
- A fatura é identificada pela data de **fechamento** ("Postagem", ~dia 14),
  não pelo vencimento. Só baixar fatura **fechada**.
- O IOF de compras internacionais ("Repasse de IOF") entra como gasto
  próprio (`taxas / IOF`), datado no fechamento.

### O que fazer com o arquivo
1. Salvar em `~/Documents/fin/` como `Fatura_Itau_*.pdf` (o nome com
   timestamp de download serve; o parser identifica o período).
2. Rodar `bash ~/Projects/ofin/scripts/sync-import.sh`.
3. Conferir avisos em `/documents`. Nada manual.

---

## Swile — vale-refeição (PDF)

O ofin entende o PDF "Swile – Extrato" (colunas: ID de movimentação, data e
hora, valor, crédito/débito, carteira, descrição). Um PDF pode cobrir vários
meses; baixar de novo um período que se sobrepõe ao anterior é seguro: cada
movimento entra uma vez só, pelo ID do Swile.

### O que fazer com o arquivo
1. Salvar em `~/Documents/fin/` como `Swile_Extrato_<de>_<até>.pdf`
   (ex.: `Swile_Extrato_2026-01-01_2026-12-13.pdf`).
2. Rodar `bash ~/Projects/ofin/scripts/sync-import.sh`.

### Como entra no ofin
- Conta própria, tipo **vale** (`BENEFIT`): não passa pela conta Itaú, então
  não mexe em "entrou / gastou / saldo da conta" (que continuam batendo com o
  extrato).
- Os gastos entram em **categorias** (alimentação), como as compras do
  cartão; a aba categorias do mês diz quanto foi pago com o vale.
- Crédito sem descrição = benefício depositado (`vale-refeição recebido`);
  `ESTORNO` abate a compra de mesmo valor.
- O PDF não imprime saldo: o saldo do vale é a soma dos movimentos a partir de
  zero, e o import avisa se essa soma ficar negativa.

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

1. PDFs (extrato + fatura + Swile) → colocar em `~/Documents/fin/` e rodar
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

"""Pergunte: the page sends a question, the Claude on the desktop (deploy/desktop/ofin_ask.py)
writes SQL, the page runs it on its own in-browser copy of the data, then sends the rows back
here for a one-paragraph answer. The model only ever sees the prompt this module builds."""
from __future__ import annotations

import json
import re

import httpx
from fastapi import APIRouter, Body, HTTPException, Request

from ..config import settings

router = APIRouter()

MAX_QUESTION = 1_000
MAX_SCHEMA = 20_000
MAX_ROWS = 12_000
WRITES = re.compile(r"(?i)\b(insert\s+(or\s+\w+\s+)?into|replace\s+into|update\s+\w+\s+set|delete\s+from|drop|alter|create|attach|pragma)\b")

SQL_SYSTEM = """Você ajuda uma pessoa a entender as próprias finanças consultando um banco SQLite com os lançamentos dela (conta corrente do Itaú, cartão de crédito e vale-refeição), já classificados.

Responda SOMENTE com um objeto JSON, sem texto antes ou depois:
{"sql": "<uma única consulta SELECT ou WITH>", "explicacao": "<uma frase curta dizendo o que a consulta mede>"}
Se as tabelas não responderem a pergunta, responda {"sql": null, "explicacao": "<por quê, numa frase>"}.

Regras:
- Valores em reais. Em lancamentos, valor é como a conta vê (positivo entrou, negativo saiu). Para gastos use a coluna gasto (positiva quando é gasto, negativa em devoluções) agrupando por mes_gasto, ou a tabela gastos.
- Entrou, gastou, sobrou, investiu e quanto o saldo variou por mês estão prontos na tabela meses; prefira ela a recalcular.
- Transferências entre contas da pessoa, pagamento de fatura e o vai-e-vem automático do CDB não são gasto nem renda; o fluxo de cada lançamento diz o que ele é.
- Nunca some um patrimônio total: o banco não sabe quanto vale o que está fora do Itaú.
- Datas são texto AAAA-MM-DD e meses AAAA-MM. Hoje é {today}. O extrato só chega depois que o mês fecha: o último mês fechado é {latest} e o mês atual nunca tem dados completos. "Último mês", "este mês" ou "mês passado" querem dizer {latest}; meses depois dele (meses.fechado = 0) só têm compras do cartão e do vale e ficam de fora de totais mensais, a não ser que a pergunta peça.
- Médias e comparações de gasto usam só meses com meses.completo = 1 (extrato e as duas faturas); diga quantos meses entraram.
- Use nomes de coluna em português e legíveis (AS total, AS mes). Ordene de forma útil e limite listas a 50 linhas.
- Buscas por estabelecimento: descricao LIKE '%texto%' em minúsculas com lower(), ou categoria/grupo.

As tabelas:
{schema}"""

ANSWER_SYSTEM = """Você recebe uma pergunta sobre finanças pessoais, a consulta SQL que a respondeu e as linhas do resultado.
Escreva a resposta em português do Brasil, em uma a três frases curtas e diretas, com os números e as unidades (R$, %, meses).
Use só os números que estão nas linhas; não invente nem extrapole. Valores em reais com duas casas no máximo, no formato R$ 1.234,56.
Se o resultado estiver vazio, diga que não achou nada. Não explique a consulta e não use markdown."""


def _authed(request: Request) -> None:
    auth = getattr(request.state, "auth", None)
    if not (auth and auth.authed):
        raise HTTPException(403, "login required")


def _text(payload: dict, key: str, limit: int, required: bool = True) -> str:
    v = payload.get(key)
    if v is None and not required:
        return ""
    if not isinstance(v, str) or (required and not v.strip()):
        raise HTTPException(400, f"{key} inválido")
    if len(v) > limit:
        raise HTTPException(400, f"{key} longo demais")
    return v


def parse_plan(raw: str) -> tuple[str | None, str]:
    cleaned = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.M).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start < 0 or end < start:
        raise ValueError("a resposta não era JSON")
    data = json.loads(cleaned[start : end + 1])
    sql = data.get("sql")
    why = str(data.get("explicacao") or "").strip()
    if sql is not None:
        sql = str(sql).strip().rstrip(";").strip()
        if not re.match(r"(?is)^(select|with)\b", sql):
            raise ValueError("a consulta não começa com SELECT ou WITH")
        if WRITES.search(re.sub(r"'(?:[^']|'')*'", "''", sql)):
            raise ValueError("a consulta tenta escrever")
    return sql or None, why


async def _model(system: str, prompt: str) -> str:
    url = settings().ask_url
    if not url:
        raise HTTPException(503, "o Pergunte não está ligado nesta instância (falta OFIN_ASK_URL)")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(150.0, connect=4.0)) as c:
            r = await c.post(url, json={"system": system, "prompt": prompt})
    except httpx.HTTPError:
        raise HTTPException(503, "o Claude do desktop não respondeu (o desktop está ligado?)")
    data = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
    if r.status_code != 200:
        raise HTTPException(503, "o Claude do desktop recusou: " + str(data.get("error") or r.status_code))
    return str(data.get("text") or "")


@router.post("/api/ask")
async def ask(request: Request, payload: dict = Body(...)) -> dict:
    _authed(request)
    stage = payload.get("stage")
    question = _text(payload, "question", MAX_QUESTION)
    if stage == "sql":
        schema = _text(payload, "schema", MAX_SCHEMA)
        today = _text(payload, "today", 10, required=False) or "?"
        latest = _text(payload, "latest_month", 7, required=False) or "?"
        history = payload.get("history") or []
        lines = []
        if isinstance(history, list):
            for h in history[-3:]:
                if isinstance(h, dict):
                    lines.append(f"Pergunta anterior: {str(h.get('q', ''))[:300]}\nConsulta: {str(h.get('sql') or '')[:1500]}\nResposta: {str(h.get('answer', ''))[:500]}")
        prompt = ("\n\n".join(lines) + "\n\n" if lines else "") + "Pergunta: " + question
        system = SQL_SYSTEM.replace("{today}", today).replace("{latest}", latest).replace("{schema}", schema)
        raw = await _model(system, prompt)
        try:
            sql, why = parse_plan(raw)
        except (ValueError, json.JSONDecodeError) as e:
            raise HTTPException(502, f"o Claude não devolveu uma consulta utilizável ({e})")
        return {"sql": sql, "text": why}
    if stage == "answer":
        sql = _text(payload, "sql", 8_000)
        rows = _text(payload, "rows", MAX_ROWS, required=False)
        raw = await _model(ANSWER_SYSTEM, f"Pergunta: {question}\n\nConsulta:\n{sql}\n\nResultado:\n{rows or '(nenhuma linha)'}")
        return {"text": raw.strip()}
    raise HTTPException(400, "stage inválido")

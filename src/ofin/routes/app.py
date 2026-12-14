from __future__ import annotations

import re
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import session_dep
from ..models import (
    Account,
    BalanceSnapshot,
    Budget,
    CategoryRule,
    Document,
    Goal,
    Loan,
    MonthClose,
    Transaction,
    TransactionOverride,
)
from ..parsers.categorize_engine import apply_rules_to_all

router = APIRouter()
WEBDIST = Path(__file__).resolve().parent.parent / "webdist"

PLAN_KINDS = {
    "cdb": ("plan_cdb_monthly", "CDB por mês"),
    "btc": ("plan_btc_monthly", "BTC por mês"),
    "rent": ("plan_rent_monthly", "aluguel por mês"),
    "floor": ("liquidity_floor", "piso de liquidez"),
    "fireMonthly": ("fire_monthly_cost", "custo de vida mensal no FIRE"),
}
ACCOUNT_CODE = {"BANK": 0, "CREDIT": 1, "BENEFIT": 2}
MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
SNAP_SOURCE_RE = re.compile(r"^[a-z0-9_]{1,32}$")
MONEY_MAX = Decimal("1e16")
APP_PATHS = (
    "/perguntas", "/perguntas/{qid}", "/pergunte", "/lancamentos", "/dados", "/dados/regras",
    "/dados/documentos/{doc_id}", "/sql",
)


def _authed(request: Request) -> bool:
    auth = getattr(request.state, "auth", None)
    return bool(auth and auth.authed)


def _require_auth(request: Request) -> None:
    if not _authed(request):
        raise HTTPException(403, "login required")


def _can_write(request: Request) -> bool:
    return (not settings().read_only) or _authed(request)


def _require_write(request: Request) -> None:
    if not _can_write(request):
        raise HTTPException(403, "read only")


def _f(v) -> float | None:
    return None if v is None else float(v)


async def _shell(request: Request):
    index = WEBDIST / "index.html"
    if not index.is_file():
        return HTMLResponse("<!doctype html><title>ofin</title><p>a interface não foi compilada: rode <code>npm run build</code> em web/</p>", status_code=503)
    return FileResponse(index, headers={"Cache-Control": "no-cache"})


@router.get("/", include_in_schema=False)
async def home(request: Request):
    return await _shell(request)


for _p in APP_PATHS:
    router.add_api_route(_p, _shell, methods=["GET"], response_class=HTMLResponse, include_in_schema=False)

# Every URL the earlier UIs printed keeps working: each lands on the question or tab that took its place.
LEGACY = {
    "/transactions": "/lancamentos",
    "/sankey": "/perguntas/fluxo",
    "/savings": "/perguntas/fluxo",
    "/fluxo": "/perguntas/fluxo",
    "/caixa": "/perguntas/pendencias",
    "/rules": "/dados/regras",
    "/regras": "/dados/regras",
    "/documents": "/dados",
    "/documentos": "/dados",
}


def _legacy(target: str):
    async def handler(request: Request):
        q = request.url.query
        return RedirectResponse(target + ("?" + q if q else ""), status_code=308)
    return handler


for _src, _dst in LEGACY.items():
    router.add_api_route(_src, _legacy(_dst), methods=["GET"], include_in_schema=False)


@router.get("/documents/{doc_id}", include_in_schema=False)
@router.get("/documentos/{doc_id}", include_in_schema=False)
async def legacy_document(doc_id: str):
    return RedirectResponse(f"/dados/documentos/{doc_id}", status_code=308)


@router.get("/m/{month}", include_in_schema=False)
async def legacy_month(month: str):
    if not MONTH_RE.match(month):
        raise HTTPException(404)
    return RedirectResponse(f"/perguntas/fechou?m={month}", status_code=308)


@router.get("/api/bundle")
async def bundle(request: Request, s: AsyncSession = Depends(session_dep)) -> dict:
    _require_auth(request)
    docs = (await s.execute(select(Document).order_by(Document.period_year, Document.period_month, Document.document_type))).scalars().all()
    doc_ix = {d.id: i for i, d in enumerate(docs)}
    rows = (
        await s.execute(
            select(Transaction, Account.type)
            .join(Account, Transaction.account_id == Account.id)
            .order_by(Transaction.date, Transaction.id)
        )
    ).all()
    tx = []
    for t, at in rows:
        raw = t.raw or {}
        cc = t.credit_card_metadata or {}
        fx = cc.get("fx") or None
        tx.append([
            t.id, t.date.isoformat(), ACCOUNT_CODE.get(at, 0), float(t.amount), t.mega, t.category, t.rule_id,
            t.description or t.description_raw or "", 1 if raw.get("is_sweep") else 0, 1 if raw.get("is_interest") else 0,
            cc.get("kind"), 1 if cc.get("is_international") else 0,
            [_f(fx.get("original_value")), fx.get("currency"), _f(fx.get("rate"))] if fx else None,
            doc_ix.get(t.document_id), _f(t.balance),
        ])
    rules = (await s.execute(select(CategoryRule).order_by(CategoryRule.priority, CategoryRule.id))).scalars().all()
    overrides = (await s.execute(select(TransactionOverride))).scalars().all()
    loans = (await s.execute(select(Loan.tx_id).where(Loan.tx_id.is_not(None), Loan.status == "open"))).scalars().all()
    closes = (await s.execute(select(MonthClose))).scalars().all()
    goals = (await s.execute(select(Goal))).scalars().all()
    budgets = (await s.execute(select(Budget).where(Budget.enabled == True))).scalars().all()  # noqa: E712
    accounts = (await s.execute(select(Account))).scalars().all()
    latest_snaps: dict[tuple, BalanceSnapshot] = {}
    for snap in (await s.execute(select(BalanceSnapshot).order_by(BalanceSnapshot.taken_at, BalanceSnapshot.id))).scalars().all():
        latest_snaps[(snap.source, snap.asset)] = snap
    by_kind = {g.kind: g for g in goals}
    plan = {k: (_f(by_kind[kind].target_amount) if kind in by_kind else None) for k, (kind, _) in PLAN_KINDS.items()}
    auth = request.state.auth
    return {
        "today": datetime.now(ZoneInfo(settings().timezone)).date().isoformat(),
        "user": auth.name or auth.user,
        "can_write": _can_write(request),
        "tx": tx,
        "docs": [
            {"id": d.id, "t": d.document_type, "y": d.period_year, "mo": d.period_month, "fn": Path(d.source_path).name, "pv": d.parser_version, "s": d.summary or {}}
            for d in docs
        ],
        "rules": [
            {"id": r.id, "pattern_type": r.pattern_type, "pattern": r.pattern, "account_type": r.account_type, "sign": r.sign, "mega": r.mega,
             "category": r.category, "is_internal": r.is_internal, "priority": r.priority, "enabled": r.enabled}
            for r in rules
        ],
        "overrides": [{"id": o.tx_id, "mega": o.mega, "category": o.category, "is_internal": o.is_internal, "note": o.note} for o in overrides],
        "loans": list(loans),
        "closed": [{"m": c.month, "caveat": c.with_caveat} for c in closes],
        "plan": plan,
        "budgets": {b.mega: float(b.amount) for b in budgets if not b.category},
        "acc": [{"id": a.id, "type": a.type, "sub": a.subtype, "name": a.name, "bal": _f(a.balance)} for a in accounts],
        "snaps": [
            {"source": x.source, "asset": x.asset, "value_brl": float(x.value_brl), "taken_at": x.taken_at.isoformat(), "note": x.note}
            for x in latest_snaps.values()
        ],
    }


@router.get("/api/documents/{doc_id}/raw")
async def document_raw(doc_id: str, request: Request, s: AsyncSession = Depends(session_dep)) -> dict:
    _require_auth(request)
    d = await s.get(Document, doc_id)
    if not d:
        raise HTTPException(404)
    return {"raw_text": d.raw_text or ""}


def _rule_fields(payload: dict) -> dict:
    pattern_type = payload.get("pattern_type") or "contains"
    if pattern_type not in ("contains", "startswith", "exact", "regex"):
        raise HTTPException(400, "bad pattern_type")
    pattern = (payload.get("pattern") or "").strip()
    if pattern_type != "regex":
        pattern = pattern.lower()
    if not pattern:
        raise HTTPException(400, "empty pattern")
    if pattern_type == "regex":
        try:
            re.compile(pattern)
        except re.error as e:
            raise HTTPException(400, f"regex inválida: {e}")
    is_internal = bool(payload.get("is_internal"))
    mega = "internal" if is_internal else (payload.get("mega") or "").strip()
    if not is_internal and mega == "internal":
        raise HTTPException(400, "escolha um grupo")
    category = (payload.get("category") or "").strip()
    if not mega or not category:
        raise HTTPException(400, "mega and category required")
    return {
        "pattern_type": pattern_type,
        "pattern": pattern,
        "mega": mega,
        "category": category,
        "account_type": _choice(payload.get("account_type"), ("BANK", "CREDIT", "BENEFIT"), "account_type"),
        "sign": _choice(payload.get("sign"), ("credit", "debit"), "sign"),
        "is_internal": is_internal,
        "priority": _int(payload.get("priority"), 100),
    }


def _choice(v, allowed: tuple, name: str):
    if v in (None, ""):
        return None
    if v not in allowed:
        raise HTTPException(400, f"bad {name}")
    return v


def _int(v, default: int) -> int:
    if v in (None, ""):
        return default
    try:
        return int(v)
    except (TypeError, ValueError):
        raise HTTPException(400, "número inválido")


def _money(v) -> Decimal:
    try:
        d = Decimal(str(v).replace(",", "."))
    except (InvalidOperation, ValueError):
        raise HTTPException(400, "valor inválido")
    if not d.is_finite() or d < 0:
        raise HTTPException(400, "valor inválido")
    return d


def _day(v) -> date:
    try:
        return date.fromisoformat(str(v or ""))
    except ValueError:
        raise HTTPException(400, "data inválida")


def _snapshot_fields(payload: dict) -> dict:
    source = str(payload.get("source") or "").strip().lower()
    if not SNAP_SOURCE_RE.match(source):
        raise HTTPException(400, "origem inválida")
    asset = str(payload.get("asset") or "").strip().upper() or None
    if asset and len(asset) > 32:
        raise HTTPException(400, "ativo inválido")
    value = _money(payload.get("value_brl"))
    if value >= MONEY_MAX:
        raise HTTPException(400, "valor inválido")
    taken_at = _day(payload.get("taken_at"))
    if taken_at > datetime.now(ZoneInfo(settings().timezone)).date():
        raise HTTPException(400, "data no futuro")
    note = str(payload.get("note") or "").strip() or None
    return {"source": source, "asset": asset, "value_brl": value.quantize(Decimal("0.01")), "taken_at": taken_at, "note": note}


@router.post("/api/rules")
async def rule_create(request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    rule = CategoryRule(**_rule_fields(payload), enabled=True, notes=payload.get("note") or "criada na tela de regras")
    s.add(rule)
    await s.flush()
    affected, _ = await apply_rules_to_all(s, only_rule_id=rule.id)
    await s.commit()
    return {"ok": True, "id": rule.id, "affected": affected}


@router.patch("/api/rules/{rule_id}")
async def rule_update(rule_id: int, request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    r = await s.get(CategoryRule, rule_id)
    if not r:
        raise HTTPException(404)
    if "enabled" in payload:
        r.enabled = bool(payload["enabled"])
    if any(k in payload for k in ("pattern", "priority", "mega", "category", "pattern_type", "account_type", "sign", "is_internal")):
        merged = {
            "pattern_type": r.pattern_type, "pattern": r.pattern, "mega": r.mega, "category": r.category, "account_type": r.account_type,
            "sign": r.sign, "is_internal": r.is_internal, "priority": r.priority,
        }
        merged.update({k: v for k, v in payload.items() if k in merged})
        if "mega" in payload and "is_internal" not in payload:
            merged["is_internal"] = payload["mega"] == "internal"
        for k, v in _rule_fields(merged).items():
            setattr(r, k, v)
    await s.flush()
    updated, skipped = await apply_rules_to_all(s)
    await s.commit()
    return {"ok": True, "updated": updated, "skipped_overrides": skipped}


@router.delete("/api/rules/{rule_id}")
async def rule_delete(rule_id: int, request: Request, s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    r = await s.get(CategoryRule, rule_id)
    if not r:
        raise HTTPException(404)
    await s.delete(r)
    await s.flush()
    updated, skipped = await apply_rules_to_all(s)
    await s.commit()
    return {"ok": True, "updated": updated, "skipped_overrides": skipped}


@router.post("/api/recategorize")
async def recategorize(request: Request, s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    updated, skipped = await apply_rules_to_all(s)
    await s.commit()
    return {"ok": True, "updated": updated, "skipped_overrides": skipped}


@router.post("/api/loans/toggle")
async def loan_toggle(request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    tx = await s.get(Transaction, payload.get("tx_id") or "")
    if not tx:
        raise HTTPException(404)
    existing = (await s.execute(select(Loan).where(Loan.tx_id == tx.id, Loan.status == "open"))).scalars().all()
    if existing:
        for loan in existing:
            await s.delete(loan)
        await s.commit()
        return {"ok": True, "open": False}
    s.add(Loan(person=(tx.category or tx.description or "?")[:128], direction="lent", principal=abs(Decimal(tx.amount)), currency_code="BRL", date=tx.date, status="open", tx_id=tx.id))
    await s.commit()
    return {"ok": True, "open": True}


@router.put("/api/months/{month}/close")
async def month_close(month: str, request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    if not MONTH_RE.match(month):
        raise HTTPException(400, "bad month")
    row = await s.get(MonthClose, month)
    if payload.get("closed"):
        if not row:
            row = MonthClose(month=month)
            s.add(row)
        row.with_caveat = bool(payload.get("caveat"))
        row.note = payload.get("note") or None
        row.closed_by = request.state.auth.user
        row.closed_at = datetime.now(timezone.utc)
    elif row:
        await s.delete(row)
    await s.commit()
    return {"ok": True}


@router.put("/api/plan")
async def plan_update(request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    goals = {g.kind: g for g in (await s.execute(select(Goal))).scalars().all()}
    for key, (kind, name) in PLAN_KINDS.items():
        if key not in payload:
            continue
        v = payload[key]
        if v is None or v == "":
            if kind in goals:
                await s.delete(goals[kind])
            continue
        g = goals.get(kind) or Goal(kind=kind, name=name, currency_code="BRL")
        g.target_amount = _money(v)
        s.add(g)
    await s.commit()
    return {"ok": True}


@router.post("/api/snapshots")
async def snapshot_create(request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    snap = BalanceSnapshot(**_snapshot_fields(payload))
    s.add(snap)
    await s.commit()
    return {"ok": True, "id": snap.id}


@router.put("/api/budgets/{mega}")
async def budget_update(mega: str, request: Request, payload: dict = Body(...), s: AsyncSession = Depends(session_dep)) -> dict:
    _require_write(request)
    await s.execute(delete(Budget).where(Budget.mega == mega, Budget.category.is_(None)))
    amount = payload.get("amount")
    if amount:
        s.add(Budget(mega=mega, category=None, period="monthly", amount=_money(amount), currency_code="BRL", enabled=True))
    await s.commit()
    return {"ok": True}

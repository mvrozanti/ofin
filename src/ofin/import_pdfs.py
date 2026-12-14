from __future__ import annotations

import json
from dataclasses import asdict
from datetime import date as _date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Iterable

import structlog
from sqlalchemy import delete, func, select, text as sql_text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from .db import session
from .models import Account, Document, Item, ParseWarning, Transaction, TransactionOverride
from .parsers.categorize_engine import classify_tx, tx_sign
from .parsers.common import deterministic_tx_id, sha256_bytes
from .parsers.extrato_itau_v1 import (
    ExtratoParseResult,
    parse_extrato as _parse_extrato_text,
)
from .parsers.fatura_itau_v1 import FaturaParseResult, parse_fatura as _parse_fatura_path
from .parsers.pdf import pdftotext_layout
from .parsers.registry import detect_document_type
from .parsers.swile_v1 import SwileParseResult, parse_swile as _parse_swile_path
from .parsers.validators import validate_extrato, validate_fatura, validate_swile

log = structlog.get_logger()

ITEM_ID = "itau-pdf"
ACCOUNT_CHECKING_ID = "itau-checking-17236-5"
ACCOUNT_CREDIT_ID = "itau-credit-platinum-9132"
SWILE_ITEM_ID = "swile-pdf"
ACCOUNT_SWILE_ID = "swile-refeicao-alimentacao"

IOF_DESCRIPTION = "IOF REPASSE INTERNACIONAL"

STATEMENT_IDENTITY = {
    "extrato": ("opening_balance", "closing_balance", "entradas_total", "saidas_total"),
    "fatura": ("posting_date", "due_date", "previous_total", "current_charges", "total"),
}

PERIOD_UNIQUE_INDEX = (
    "CREATE UNIQUE INDEX IF NOT EXISTS uq_documents_period "
    "ON documents (document_type, account_id, period_year, period_month)"
)


def _jsonable(v):
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, (_date, datetime)):
        return v.isoformat()
    if isinstance(v, dict):
        return {k: _jsonable(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_jsonable(x) for x in v]
    return v


async def _ensure_item(s: AsyncSession, item_id: str = ITEM_ID, connector_name: str = "itau-pdf") -> None:
    stmt = pg_insert(Item).values(
        id=item_id,
        connector_name=connector_name,
        status="active",
    ).on_conflict_do_nothing(index_elements=[Item.id])
    await s.execute(stmt)


async def _ensure_account(
    s: AsyncSession,
    account_id: str,
    *,
    type_: str,
    subtype: str,
    name: str,
    marketing_name: str,
    number: str,
    balance: Decimal | None = None,
    item_id: str = ITEM_ID,
) -> None:
    values = {
        "id": account_id,
        "item_id": item_id,
        "type": type_,
        "subtype": subtype,
        "name": name,
        "marketing_name": marketing_name,
        "number": number,
        "currency_code": "BRL",
    }
    update = dict(values)
    update.pop("id")
    update.pop("item_id")
    if balance is not None:
        values["balance"] = balance
        update["balance"] = balance
    stmt = pg_insert(Account).values(**values).on_conflict_do_update(
        index_elements=[Account.id], set_=update
    )
    await s.execute(stmt)


async def _update_account_balance_from_latest(s: AsyncSession, account_id: str) -> None:
    """Set Account.balance to closing_balance from the latest extrato (by period).

    For credit account, we don't track a 'balance' (it's a card, value changes
    daily); leave NULL so dashboard treats as informational.
    """
    if account_id != ACCOUNT_CHECKING_ID:
        return
    rows = (
        await s.execute(
            select(Document.summary)
            .where(Document.account_id == account_id, Document.document_type == "extrato")
            .order_by(Document.period_year.desc(), Document.period_month.desc())
            .limit(1)
        )
    ).scalars().all()
    if not rows:
        return
    summary = rows[0] or {}
    cb = summary.get("closing_balance")
    if cb is None:
        return
    try:
        balance = Decimal(str(cb))
    except Exception:
        return
    obj = await s.get(Account, account_id)
    if obj is not None:
        obj.balance = balance


async def _upsert_document(
    s: AsyncSession,
    *,
    doc_id: str,
    source_path: str,
    doc_type: str,
    issuer: str,
    parser_version: str,
    period_year: int | None,
    period_month: int | None,
    account_id: str | None,
    summary: dict,
    file_size: int,
    file_sha256: str,
    raw_text: str,
) -> None:
    values = {
        "id": doc_id,
        "source_path": source_path,
        "document_type": doc_type,
        "issuer": issuer,
        "parser_version": parser_version,
        "period_year": period_year,
        "period_month": period_month,
        "account_id": account_id,
        "summary": _jsonable(summary),
        "file_size": file_size,
        "file_sha256": file_sha256,
        "raw_text": raw_text,
        "parsed_at": datetime.now(timezone.utc),
    }
    stmt = pg_insert(Document).values(**values).on_conflict_do_update(
        index_elements=[Document.id],
        set_={k: v for k, v in values.items() if k != "id"},
    )
    await s.execute(stmt)


async def _replace_warnings(s: AsyncSession, doc_id: str, warnings: list) -> None:
    await s.execute(delete(ParseWarning).where(ParseWarning.document_id == doc_id))
    if not warnings:
        return
    rows = [
        {
            "document_id": doc_id,
            "severity": w.severity,
            "code": w.code,
            "message": w.message,
            "raw_line": w.raw_line,
            "diff": _jsonable(w.diff) if w.diff else None,
        }
        for w in warnings
    ]
    await s.execute(pg_insert(ParseWarning).values(rows))


def apply_overrides(rows: list[dict], overrides: dict[str, TransactionOverride]) -> None:
    """Re-apply manual categorizations the way POST /categorize wrote them."""
    for row in rows:
        ov = overrides.get(row["id"])
        if ov is None or not (ov.mega or ov.category or ov.is_internal is not None):
            continue
        row["mega"] = ov.mega or row["mega"]
        row["category"] = ov.category or row["category"]
        row["rule_id"] = None
        raw = dict(row.get("raw") or {})
        if ov.is_internal is not None and not raw.get("is_sweep"):
            raw["is_internal"] = bool(ov.is_internal)
        row["raw"] = raw


async def _replace_doc_transactions(
    s: AsyncSession,
    doc_id: str,
    rows: list[dict],
) -> int:
    # Every sync re-imports every PDF. Rows are upserted in place, never
    # deleted and re-inserted: a delete cascades to transaction_overrides and
    # transaction_tags and unlinks loans, wiping manual work on each sync.
    ids = [r["id"] for r in rows]
    stale = delete(Transaction).where(Transaction.document_id == doc_id)
    if ids:
        stale = stale.where(Transaction.id.not_in(ids))
    await s.execute(stale)
    if not rows:
        return 0
    overrides = {
        o.tx_id: o
        for o in (await s.execute(select(TransactionOverride).where(TransactionOverride.tx_id.in_(ids)))).scalars().all()
    }
    apply_overrides(rows, overrides)
    stmt = pg_insert(Transaction).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=[Transaction.id],
        set_={k: stmt.excluded[k] for k in rows[0] if k != "id"},
    )
    await s.execute(stmt)
    return len(rows)


async def _extrato_to_tx_rows(s_db: AsyncSession, doc_id: str, account_id: str, result: ExtratoParseResult) -> list[dict]:
    rows = []
    s = result.summary
    period = (s.period_year, s.period_month)
    seen: dict[tuple, int] = {}
    for t in result.transactions:
        key = (t.when, t.raw_line, t.amount)
        occ = seen.get(key, 0)
        seen[key] = occ + 1
        tx_id = deterministic_tx_id(doc_id, t.when, t.raw_line, t.amount, occ)
        type_ = "CREDIT" if t.amount > 0 else "DEBIT"
        sign = tx_sign("BANK", t.amount)
        mega, category, is_internal_eng, rule_id = await classify_tx(
            s_db, description=t.description, account_type="BANK", sign=sign,
        )
        is_internal_final = True if t.is_sweep else is_internal_eng
        merchant = None
        payment_data = None
        d_lower = (t.description_norm or t.description).lower()
        if "pix" in d_lower:
            payment_data = {"paymentMethod": "PIX"}
        rows.append(
            {
                "id": tx_id,
                "account_id": account_id,
                "amount": t.amount,
                "balance": t.balance_after,
                "currency_code": "BRL",
                "description": t.description,
                "description_raw": t.raw_line,
                "type": type_,
                "category": category,
                "category_id": None,
                "payment_data": payment_data,
                "credit_card_metadata": None,
                "merchant": merchant,
                "date": t.when,
                "raw": {
                    "doc_period": f"{period[0]:04d}-{period[1]:02d}",
                    "is_sweep": t.is_sweep,
                    "is_interest": t.is_interest,
                    "is_internal": is_internal_final,
                },
                "document_id": doc_id,
                "raw_line": t.raw_line,
                "mega": mega,
                "rule_id": rule_id,
            }
        )
    return rows


async def _fatura_to_tx_rows(s_db: AsyncSession, doc_id: str, account_id: str, result: FaturaParseResult) -> list[dict]:
    rows = []
    s = result.summary
    seen: dict[tuple, int] = {}
    for pmt in result.payments:
        key = (pmt.when, pmt.raw_line, pmt.amount)
        occ = seen.get(key, 0)
        seen[key] = occ + 1
        tx_id = deterministic_tx_id(doc_id, pmt.when, pmt.raw_line, pmt.amount, occ)
        rows.append(
            {
                "id": tx_id,
                "account_id": account_id,
                "amount": pmt.amount,
                "balance": None,
                "currency_code": "BRL",
                "description": pmt.description,
                "description_raw": pmt.raw_line,
                "type": "CREDIT" if pmt.amount > 0 else "DEBIT",
                "category": "pagamento_fatura",
                "category_id": None,
                "payment_data": None,
                "credit_card_metadata": {"kind": "payment"},
                "merchant": None,
                "date": pmt.when,
                "raw": {
                    "posting_date": s.posting_date.isoformat() if s.posting_date else None,
                    "is_internal": True,
                },
                "document_id": doc_id,
                "raw_line": pmt.raw_line,
                "mega": "internal",
                "rule_id": None,
            }
        )
    for t in result.transactions:
        key = (t.when, t.raw_line, t.amount_brl)
        occ = seen.get(key, 0)
        seen[key] = occ + 1
        tx_id = deterministic_tx_id(doc_id, t.when, t.raw_line, t.amount_brl, occ)
        type_ = "CREDIT" if t.amount_brl < 0 else "DEBIT"
        sign = tx_sign("CREDIT", t.amount_brl)
        mega, category, is_internal_eng, rule_id = await classify_tx(
            s_db,
            description=t.merchant,
            account_type="CREDIT",
            sign=sign,
            is_international=t.is_international,
            fatura_category_hint=t.category,
        )
        merchant = {"name": t.merchant} if t.merchant else None
        cc_meta = {
            "category_label": t.category,
            "city": t.city,
            "is_international": t.is_international,
        }
        if t.amount_brl < 0:
            cc_meta["kind"] = "refund"
        if t.fx_original_value is not None:
            cc_meta["fx"] = {
                "original_value": str(t.fx_original_value),
                "currency": t.fx_currency,
                "rate": str(t.fx_rate) if t.fx_rate is not None else None,
            }
        rows.append(
            {
                "id": tx_id,
                "account_id": account_id,
                "amount": t.amount_brl,
                "balance": None,
                "currency_code": "BRL",
                "description": t.merchant,
                "description_raw": t.raw_line,
                "type": type_,
                "category": category,
                "category_id": None,
                "payment_data": None,
                "credit_card_metadata": cc_meta,
                "merchant": merchant,
                "date": t.when,
                "raw": {
                    "posting_date": s.posting_date.isoformat() if s.posting_date else None,
                    "is_internal": is_internal_eng,
                },
                "document_id": doc_id,
                "raw_line": t.raw_line,
                "mega": mega,
                "rule_id": rule_id,
            }
        )
    iof_row = await _iof_tx_row(s_db, doc_id, account_id, result)
    if iof_row is not None:
        rows.append(iof_row)
    return rows


async def _iof_tx_row(s_db: AsyncSession, doc_id: str, account_id: str, result: FaturaParseResult) -> dict | None:
    s = result.summary
    iof = s.iof_repasse or Decimal(0)
    if iof <= 0 or s.posting_date is None:
        return None
    raw_line = f"{IOF_DESCRIPTION} {s.posting_date.isoformat()} {iof}"
    mega, category, is_internal_eng, rule_id = await classify_tx(
        s_db, description=IOF_DESCRIPTION, account_type="CREDIT", sign=tx_sign("CREDIT", iof), is_international=True,
    )
    return {
        "id": deterministic_tx_id(doc_id, s.posting_date, raw_line, iof, 0),
        "account_id": account_id,
        "amount": iof,
        "balance": None,
        "currency_code": "BRL",
        "description": IOF_DESCRIPTION,
        "description_raw": raw_line,
        "type": "DEBIT",
        "category": category,
        "category_id": None,
        "payment_data": None,
        "credit_card_metadata": {"kind": "iof", "is_international": True},
        "merchant": None,
        "date": s.posting_date,
        "raw": {
            "posting_date": s.posting_date.isoformat(),
            "is_internal": is_internal_eng,
            "synthesized": "iof_repasse",
        },
        "document_id": doc_id,
        "raw_line": raw_line,
        "mega": mega,
        "rule_id": rule_id,
    }


async def _swile_to_tx_rows(s_db: AsyncSession, doc_id: str, account_id: str, result: SwileParseResult) -> list[dict]:
    rows = []
    for t in result.transactions:
        sign = tx_sign("BENEFIT", t.amount)
        mega, category, is_internal_eng, rule_id = await classify_tx(
            s_db, description=t.description, account_type="BENEFIT", sign=sign,
        )
        refund = t.amount > 0 and "estorno" in t.description.lower()
        kind = "refund" if refund else "deposit" if t.amount > 0 else None
        rows.append(
            {
                "id": f"swile-{t.movement_id}",
                "account_id": account_id,
                "amount": t.amount,
                "balance": None,
                "currency_code": "BRL",
                "description": t.description,
                "description_raw": t.raw_line,
                "type": "CREDIT" if t.amount > 0 else "DEBIT",
                "category": category,
                "category_id": None,
                "payment_data": None,
                "credit_card_metadata": {"kind": kind} if kind else None,
                "merchant": {"name": t.description} if t.amount < 0 else None,
                "date": t.when,
                "raw": {
                    "movement_id": t.movement_id,
                    "at": t.at.isoformat(),
                    "wallet": t.wallet,
                    "is_internal": is_internal_eng,
                },
                "document_id": doc_id,
                "raw_line": t.raw_line,
                "mega": mega,
                "rule_id": rule_id,
            }
        )
    return rows


async def _update_swile_balance(s: AsyncSession) -> None:
    # The statement prints no balance. Every Swile import checks that the
    # running sum from zero never goes negative, so the sum of all movements
    # is the wallet balance.
    total = (
        await s.execute(select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.account_id == ACCOUNT_SWILE_ID))
    ).scalar_one()
    obj = await s.get(Account, ACCOUNT_SWILE_ID)
    if obj is not None:
        obj.balance = Decimal(str(total))


def _statement_identity(doc_type: str, summary: dict | None) -> tuple:
    values = summary or {}
    return tuple(
        None if values.get(k) is None else str(_jsonable(values.get(k))) for k in STATEMENT_IDENTITY[doc_type]
    )


async def _period_clash(
    s: AsyncSession,
    *,
    doc_id: str,
    doc_type: str,
    account_id: str,
    period_year: int | None,
    period_month: int | None,
    summary: dict,
    source_path: Path,
) -> dict | None:
    if period_year is None or period_month is None:
        return None
    existing = (
        await s.execute(
            select(Document).where(
                Document.document_type == doc_type,
                Document.account_id == account_id,
                Document.period_year == period_year,
                Document.period_month == period_month,
                Document.id != doc_id,
            )
        )
    ).scalars().first()
    if existing is None:
        return None
    same = _statement_identity(doc_type, existing.summary) == _statement_identity(doc_type, summary)
    return {
        "doc_id": doc_id,
        "type": "duplicate" if same else "conflict",
        "doc_type": doc_type,
        "period": f"{period_year:04d}-{period_month:02d}",
        "path": str(source_path),
        "kept": Path(existing.source_path).name,
        "tx": 0,
        "warnings": 0,
    }


def _extrato_summary_dict(result: ExtratoParseResult) -> dict:
    s = result.summary
    return {
        "agency": s.agency,
        "account": s.account,
        "period_year": s.period_year,
        "period_month": s.period_month,
        "opening_balance": s.opening_balance,
        "opening_date": s.opening_date,
        "closing_balance": s.closing_balance,
        "closing_date": s.closing_date,
        "entradas_total": s.entradas_total,
        "saidas_total": s.saidas_total,
        "sweep_credit_total": s.sweep_credit_total,
        "sweep_debit_total": s.sweep_debit_total,
        "saldo_anterior_ledger": s.saldo_anterior_ledger,
        "saldo_final_ledger": s.saldo_final_ledger,
        "saldo_cc_ledger": s.saldo_cc_ledger,
        "cdb_snapshots": [
            {"date": c.when, "cdb_balance": c.cdb_balance} for c in result.cdb_snapshots
        ],
        "n_transactions": len(result.transactions),
    }


def _fatura_summary_dict(result: FaturaParseResult) -> dict:
    s = result.summary
    return {
        "card_brand": s.card_brand,
        "card_last4": s.card_last4,
        "posting_date": s.posting_date,
        "due_date": s.due_date,
        "emission_date": s.emission_date,
        "next_close_estimated": s.next_close_estimated,
        "previous_total": s.previous_total,
        "payment_amount": s.payment_amount,
        "payment_date": s.payment_date,
        "financed_balance": s.financed_balance,
        "current_charges": s.current_charges,
        "total": s.total,
        "limit_total": s.limit_total,
        "limit_available": s.limit_available,
        "limit_used": s.limit_used,
        "domestic_subtotal": s.domestic_subtotal,
        "international_subtotal": s.international_subtotal,
        "international_credits": s.international_credits,
        "iof_repasse": s.iof_repasse,
        "international_total_with_iof": s.international_total_with_iof,
        "n_payments": len(result.payments),
        "n_transactions": len(result.transactions),
    }


async def import_pdf(s: AsyncSession, pdf_path: str | Path) -> dict:
    p = Path(pdf_path)
    data = p.read_bytes()
    file_sha = sha256_bytes(data)
    doc_id = file_sha[:32]
    doc_type, parser_version, _fp = detect_document_type(pdf_path)

    await _ensure_item(s)

    if doc_type == "extrato":
        text = pdftotext_layout(pdf_path)
        result = _parse_extrato_text(text)
        warnings = validate_extrato(result)
        clash = await _period_clash(
            s,
            doc_id=doc_id,
            doc_type="extrato",
            account_id=ACCOUNT_CHECKING_ID,
            period_year=result.summary.period_year,
            period_month=result.summary.period_month,
            summary=_extrato_summary_dict(result),
            source_path=p,
        )
        if clash is not None:
            return clash
        await _ensure_account(
            s,
            ACCOUNT_CHECKING_ID,
            type_="BANK",
            subtype="CHECKING",
            name=f"Itaú {result.summary.account} ag {result.summary.agency}",
            marketing_name=f"Itaú CC {result.summary.account}",
            number=result.summary.account,
        )
        await _upsert_document(
            s,
            doc_id=doc_id,
            source_path=str(p),
            doc_type="extrato",
            issuer="itau",
            parser_version=parser_version,
            period_year=result.summary.period_year,
            period_month=result.summary.period_month,
            account_id=ACCOUNT_CHECKING_ID,
            summary=_extrato_summary_dict(result),
            file_size=len(data),
            file_sha256=file_sha,
            raw_text=text,
        )
        tx_rows = await _extrato_to_tx_rows(s, doc_id, ACCOUNT_CHECKING_ID, result)
        await _replace_warnings(s, doc_id, warnings)
        n = await _replace_doc_transactions(s, doc_id, tx_rows)
        await _update_account_balance_from_latest(s, ACCOUNT_CHECKING_ID)
        return {"doc_id": doc_id, "type": "extrato", "path": str(p), "tx": n, "warnings": len(warnings)}

    if doc_type == "fatura":
        result = _parse_fatura_path(pdf_path)
        warnings = validate_fatura(result)
        text = pdftotext_layout(pdf_path)
        posting = result.summary.posting_date
        clash = await _period_clash(
            s,
            doc_id=doc_id,
            doc_type="fatura",
            account_id=ACCOUNT_CREDIT_ID,
            period_year=posting.year if posting else None,
            period_month=posting.month if posting else None,
            summary=_fatura_summary_dict(result),
            source_path=p,
        )
        if clash is not None:
            return clash
        await _ensure_account(
            s,
            ACCOUNT_CREDIT_ID,
            type_="CREDIT",
            subtype="CREDIT_CARD",
            name="Itaú Platinum 9132",
            marketing_name=f"Itaú {result.summary.card_brand} {result.summary.card_last4}",
            number=f"4705XXXXXXXX{result.summary.card_last4 or '9132'}",
        )
        py = result.summary.posting_date.year if result.summary.posting_date else None
        pm = result.summary.posting_date.month if result.summary.posting_date else None
        await _upsert_document(
            s,
            doc_id=doc_id,
            source_path=str(p),
            doc_type="fatura",
            issuer="itau",
            parser_version=parser_version,
            period_year=py,
            period_month=pm,
            account_id=ACCOUNT_CREDIT_ID,
            summary=_fatura_summary_dict(result),
            file_size=len(data),
            file_sha256=file_sha,
            raw_text=text,
        )
        tx_rows = await _fatura_to_tx_rows(s, doc_id, ACCOUNT_CREDIT_ID, result)
        await _replace_warnings(s, doc_id, warnings)
        n = await _replace_doc_transactions(s, doc_id, tx_rows)
        return {"doc_id": doc_id, "type": "fatura", "path": str(p), "tx": n, "warnings": len(warnings)}

    if doc_type == "swile":
        result = _parse_swile_path(pdf_path)
        warnings = validate_swile(result)
        text = pdftotext_layout(pdf_path)
        await _ensure_item(s, SWILE_ITEM_ID, "swile-pdf")
        await _ensure_account(
            s,
            ACCOUNT_SWILE_ID,
            type_="BENEFIT",
            subtype="MEAL_VOUCHER",
            name="Swile " + (result.summary.wallets[0] if result.summary.wallets else "benefício"),
            marketing_name="Swile vale-refeição",
            number="swile",
            item_id=SWILE_ITEM_ID,
        )
        await _upsert_document(
            s,
            doc_id=doc_id,
            source_path=str(p),
            doc_type="swile",
            issuer="swile",
            parser_version=parser_version,
            period_year=None,
            period_month=None,
            account_id=ACCOUNT_SWILE_ID,
            summary=asdict(result.summary),
            file_size=len(data),
            file_sha256=file_sha,
            raw_text=text,
        )
        tx_rows = await _swile_to_tx_rows(s, doc_id, ACCOUNT_SWILE_ID, result)
        await _replace_warnings(s, doc_id, warnings)
        n = await _replace_doc_transactions(s, doc_id, tx_rows)
        await _update_swile_balance(s)
        return {"doc_id": doc_id, "type": "swile", "path": str(p), "tx": n, "warnings": len(warnings)}

    return {"doc_id": doc_id, "type": "unknown", "path": str(p), "tx": 0, "warnings": 1}


async def init_schema() -> None:
    from .db import engine
    from .models import Base
    async with engine().begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(sql_text(PERIOD_UNIQUE_INDEX))


async def import_directory(directory: str | Path) -> dict:
    await init_schema()
    from .parsers.seed_rules import migrate_seed_rules, seed_default_rules
    async with session() as s:
        n = await seed_default_rules(s)
        if n:
            log.info("seeded_rules_cli", n=n)
        if await migrate_seed_rules(s):
            log.info("seed_migrated_cli")
    d = Path(directory)
    pdfs = sorted(d.glob("*.pdf"))
    results = []
    async with session() as s:
        for pdf in pdfs:
            try:
                r = await import_pdf(s, pdf)
                await s.commit()
            except Exception as e:
                await s.rollback()
                log.error("import_failed", path=str(pdf), err=str(e))
                r = {"doc_id": None, "type": "error", "error": str(e), "path": str(pdf)}
            results.append(r)
    counts = {"extrato": 0, "fatura": 0, "swile": 0, "duplicate": 0, "conflict": 0, "unknown": 0, "error": 0}
    for r in results:
        counts[r.get("type", "error")] = counts.get(r.get("type", "error"), 0) + 1
    return {"directory": str(d), "n": len(pdfs), "counts": counts, "results": results}

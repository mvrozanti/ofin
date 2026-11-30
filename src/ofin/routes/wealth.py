from __future__ import annotations

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, Form, HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import session_dep
from ..models import BalanceSnapshot, Loan, LoanPayment

router = APIRouter(tags=["wealth"])


def _parse_amount(raw: str) -> Decimal:
    try:
        return Decimal(raw.replace(".", "").replace(",", ".") if "," in raw else raw)
    except Exception:
        raise HTTPException(400, "invalid amount")


def _parse_date(raw: str) -> date:
    if not raw:
        return date.today()
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise HTTPException(400, "invalid date")


@router.post("/snapshots")
async def snapshot_create(
    source: str = Form(...),
    asset: str = Form(""),
    quantity: str = Form(""),
    value_brl: str = Form(...),
    taken_at: str = Form(""),
    note: str = Form(""),
    s: AsyncSession = Depends(session_dep),
):
    qty = None
    if quantity.strip():
        try:
            qty = Decimal(quantity.replace(",", "."))
        except Exception:
            raise HTTPException(400, "invalid quantity")
    snap = BalanceSnapshot(
        source=source.strip().lower(),
        asset=(asset.strip().upper() or None),
        quantity=qty,
        value_brl=_parse_amount(value_brl),
        taken_at=_parse_date(taken_at),
        note=note.strip() or None,
    )
    s.add(snap)
    await s.commit()
    return RedirectResponse("/savings", status_code=303)


@router.post("/snapshots/{snapshot_id}/delete")
async def snapshot_delete(snapshot_id: int, s: AsyncSession = Depends(session_dep)):
    snap = await s.get(BalanceSnapshot, snapshot_id)
    if not snap:
        raise HTTPException(404)
    await s.delete(snap)
    await s.commit()
    return RedirectResponse("/savings", status_code=303)


@router.post("/loans")
async def loan_create(
    person: str = Form(...),
    principal: str = Form(...),
    direction: str = Form("lent"),
    loan_date: str = Form(""),
    note: str = Form(""),
    tx_id: str = Form(""),
    s: AsyncSession = Depends(session_dep),
):
    if direction not in ("lent", "borrowed"):
        raise HTTPException(400, "invalid direction")
    loan = Loan(
        person=person.strip(),
        direction=direction,
        principal=_parse_amount(principal),
        date=_parse_date(loan_date),
        note=note.strip() or None,
        tx_id=tx_id.strip() or None,
        status="open",
    )
    s.add(loan)
    await s.commit()
    return RedirectResponse("/savings", status_code=303)


@router.post("/loans/{loan_id}/payments")
async def loan_payment_create(
    loan_id: int,
    amount: str = Form(...),
    payment_date: str = Form(""),
    note: str = Form(""),
    tx_id: str = Form(""),
    s: AsyncSession = Depends(session_dep),
):
    loan = await s.get(Loan, loan_id)
    if not loan:
        raise HTTPException(404)
    already_paid = sum(
        (p.amount for p in (await s.execute(select(LoanPayment).where(LoanPayment.loan_id == loan_id))).scalars()),
        Decimal(0),
    )
    payment = LoanPayment(
        loan_id=loan_id,
        amount=_parse_amount(amount),
        date=_parse_date(payment_date),
        note=note.strip() or None,
        tx_id=tx_id.strip() or None,
    )
    s.add(payment)
    if already_paid + payment.amount >= loan.principal:
        loan.status = "repaid"
    await s.commit()
    return RedirectResponse("/savings", status_code=303)


@router.post("/loans/{loan_id}/status")
async def loan_status(
    loan_id: int,
    status: str = Form(...),
    s: AsyncSession = Depends(session_dep),
):
    if status not in ("open", "repaid", "written_off"):
        raise HTTPException(400, "invalid status")
    loan = await s.get(Loan, loan_id)
    if not loan:
        raise HTTPException(404)
    loan.status = status
    await s.commit()
    return RedirectResponse("/savings", status_code=303)

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import date
from itertools import groupby

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import Document

Month = tuple[int, int]


def next_month(m: Month) -> Month:
    y, mo = m
    return (y + 1, 1) if mo == 12 else (y, mo + 1)


def fmt_month(m: Month) -> str:
    return f"{m[0]:04d}-{m[1]:02d}"


def month_end(m: Month) -> date:
    return date(m[0], m[1], calendar.monthrange(m[0], m[1])[1])


MISSING_LABEL = {
    "extrato": "extrato",
    "fatura_mes": "fatura que fecha no mês",
    "fatura_seguinte": "fatura que fecha no mês seguinte",
}


@dataclass(frozen=True, slots=True)
class MonthCoverage:
    month: Month
    missing: tuple[tuple[str, Month], ...]

    @property
    def complete(self) -> bool:
        return not self.missing

    @property
    def kinds(self) -> tuple[str, ...]:
        return tuple(k for k, _ in self.missing)

    def describe(self) -> str:
        return ", ".join(
            f"extrato {fmt_month(m)}" if k == "extrato" else f"fatura que fecha em {fmt_month(m)}"
            for k, m in self.missing
        )


def month_coverage(extratos: set[Month], faturas: set[Month]) -> list[MonthCoverage]:
    if not extratos:
        return []
    out: list[MonthCoverage] = []
    m = min(extratos | faturas)
    last = max(extratos)
    while m <= last:
        missing: list[tuple[str, Month]] = []
        nxt = next_month(m)
        if m not in extratos:
            missing.append(("extrato", m))
        if m not in faturas:
            missing.append(("fatura_mes", m))
        if nxt not in faturas:
            missing.append(("fatura_seguinte", nxt))
        out.append(MonthCoverage(month=m, missing=tuple(missing)))
        m = nxt
    return out


def pending_downloads(
    extratos: set[Month], faturas: set[Month], next_close: date | None, today: date
) -> list[str]:
    out: list[str] = []
    if extratos:
        m = next_month(max(extratos))
        while month_end(m) < today:
            out.append(f"extrato {fmt_month(m)} (mês já fechou)")
            m = next_month(m)
    if faturas and next_close is not None:
        close = next_close
        while close <= today:
            out.append(f"fatura que fecha em {close.strftime('%d/%m/%Y')} (já fechou)")
            y, mo = next_month((close.year, close.month))
            close = date(y, mo, min(close.day, calendar.monthrange(y, mo)[1]))
    return out


def render(coverage: list[MonthCoverage], pending: list[str]) -> str:
    lines = [
        "cobertura por mês — mês M completo = extrato de M + fatura que fecha em M + fatura que fecha em M+1",
    ]
    for _, run in groupby(coverage, key=lambda c: c.kinds):
        grp = list(run)
        first, last = grp[0], grp[-1]
        span = fmt_month(first.month) if first is last else f"{fmt_month(first.month)} → {fmt_month(last.month)}"
        if first.complete:
            lines.append(f"  {span:<20} completo ({len(grp)} meses)")
        elif first is last:
            lines.append(f"  {span:<20} INCOMPLETO — falta: {first.describe()}")
        else:
            labels = ", ".join(MISSING_LABEL[k] for k in first.kinds)
            lines.append(f"  {span:<20} INCOMPLETO ({len(grp)} meses) — falta: {labels}")
    lines.append("baixar agora:" if pending else "baixar agora: nada — tudo que já fechou está importado")
    lines.extend(f"  - {p}" for p in pending)
    return "\n".join(lines)


async def coverage_report(s: AsyncSession, today: date | None = None) -> str:
    rows = (
        await s.execute(
            select(Document.document_type, Document.period_year, Document.period_month, Document.summary).where(
                Document.period_year.is_not(None), Document.period_month.is_not(None)
            )
        )
    ).all()
    extratos = {(y, m) for t, y, m, _ in rows if t == "extrato"}
    faturas = {(y, m) for t, y, m, _ in rows if t == "fatura"}
    latest = max(((y, m, summ) for t, y, m, summ in rows if t == "fatura"), default=None, key=lambda r: (r[0], r[1]))
    next_close = None
    if latest is not None and (latest[2] or {}).get("next_close_estimated"):
        next_close = date.fromisoformat(str(latest[2]["next_close_estimated"])[:10])
    cov = month_coverage(extratos, faturas)
    return render(cov, pending_downloads(extratos, faturas, next_close, today or date.today()))

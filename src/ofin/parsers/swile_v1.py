from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from .common import normalize_spaces, parse_brl, parse_date_full, strip_accents
from .pdf import pdf_rows

DEPOSIT_DESCRIPTION = "CREDITO DE BENEFICIO SWILE"

_MOVE_RE = re.compile(
    r"^(\d{6,})\s+(\d{2}/\d{2}/\d{4}),\s*(\d{2}:\d{2}:\d{2})\s+((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s+(Cr[ée]dito|D[ée]bito)$"
)
_PERIOD_RE = re.compile(r"Per[íi]odo:\s*(\d{2}/\d{2}/\d{4})\s*\S\s*(\d{2}/\d{2}/\d{4})")
_EXTRACTED_RE = re.compile(r"Extra[íi]do em:\s*(\d{2}/\d{2}/\d{4})")


@dataclass(slots=True)
class SwileTx:
    movement_id: str
    when: date
    at: datetime
    amount: Decimal
    wallet: str
    description: str
    raw_line: str


@dataclass(slots=True)
class SwileSummary:
    period_from: date | None = None
    period_to: date | None = None
    extracted_on: date | None = None
    n_movements: int = 0
    n_descriptions: int = 0
    credits_total: Decimal = Decimal(0)
    debits_total: Decimal = Decimal(0)
    deposits_total: Decimal = Decimal(0)
    wallets: list[str] = field(default_factory=list)
    min_running_balance: Decimal = Decimal(0)
    closing_balance: Decimal = Decimal(0)


@dataclass(slots=True)
class SwileParseResult:
    summary: SwileSummary
    transactions: list[SwileTx]


def is_swile(text: str) -> bool:
    norm = strip_accents(text).lower()
    return "swile" in norm and "extrato" in norm and "id de movimentacao" in norm


def parse_swile(pdf_path: str | Path) -> SwileParseResult:
    """The statement prints two column blocks on separate pages: first every
    (id, date, amount, kind) row, then every (wallet, description) row, in the
    same order. Rows are paired by position, so the block counts must match."""
    summary = SwileSummary()
    moves: list[tuple[str, date, datetime, Decimal, str]] = []
    descs: list[tuple[str, str]] = []
    desc_x: float | None = None
    in_desc_block = False

    for page in pdf_rows(pdf_path):
        for row in page:
            text = normalize_spaces(" ".join(w["text"] for w in row))
            if not text:
                continue
            if summary.period_from is None and (m := _PERIOD_RE.search(text)):
                summary.period_from = parse_date_full(m.group(1))
                summary.period_to = parse_date_full(m.group(2))
                continue
            if summary.extracted_on is None and (m := _EXTRACTED_RE.search(text)):
                summary.extracted_on = parse_date_full(m.group(1))
                continue
            if m := _MOVE_RE.match(text):
                mid, d, t, val, kind = m.groups()
                when = parse_date_full(d)
                amount = parse_brl(val)
                if when is None or amount is None:
                    continue
                at = datetime.combine(when, datetime.strptime(t, "%H:%M:%S").time())
                signed = amount if strip_accents(kind).lower().startswith("credito") else -amount
                moves.append((mid, when, at, signed, text))
                continue
            head = strip_accents(text).lower()
            if head.startswith("carteira") and "descricao" in head:
                in_desc_block = True
                desc_x = next(float(w["x0"]) for w in row if strip_accents(w["text"]).lower().startswith("descri"))
                continue
            if in_desc_block and desc_x is not None:
                wallet = normalize_spaces(" ".join(w["text"] for w in row if float(w["x0"]) < desc_x - 2))
                if not wallet:
                    continue
                desc = normalize_spaces(" ".join(w["text"] for w in row if float(w["x0"]) >= desc_x - 2))
                descs.append((wallet, desc))

    summary.n_movements = len(moves)
    summary.n_descriptions = len(descs)
    txs: list[SwileTx] = []
    for i, (mid, when, at, amount, raw) in enumerate(moves):
        wallet, desc = descs[i] if i < len(descs) else ("", "")
        if not desc and amount > 0:
            desc = DEPOSIT_DESCRIPTION
            summary.deposits_total += amount
        txs.append(SwileTx(mid, when, at, amount, wallet, desc, f"{raw} | {wallet} | {desc}"))
        if amount > 0:
            summary.credits_total += amount
        else:
            summary.debits_total -= amount
        if wallet and wallet not in summary.wallets:
            summary.wallets.append(wallet)

    running = Decimal(0)
    lowest = Decimal(0)
    for t in sorted(txs, key=lambda x: (x.at, x.movement_id)):
        running += t.amount
        lowest = min(lowest, running)
    summary.min_running_balance = lowest
    summary.closing_balance = running
    return SwileParseResult(summary=summary, transactions=txs)

from datetime import date
from decimal import Decimal

from ofin.import_pdfs import _statement_identity
from ofin.parsers.categorize_engine import tx_sign


def test_statement_identity_ignores_storage_format():
    parsed = {"posting_date": date(2026, 7, 14), "due_date": date(2026, 7, 21), "previous_total": Decimal("2069.57"),
              "current_charges": Decimal("1911.06"), "total": Decimal("0.00")}
    stored = {"posting_date": "2026-07-14", "due_date": "2026-07-21", "previous_total": "2069.57",
              "current_charges": "1911.06", "total": "0.00", "n_transactions": 6}
    assert _statement_identity("fatura", parsed) == _statement_identity("fatura", stored)


def test_statement_identity_differs_when_totals_differ():
    a = {"opening_balance": "1.00", "closing_balance": "2.00", "entradas_total": "1.00", "saidas_total": "0.00"}
    b = dict(a, closing_balance="3.00")
    assert _statement_identity("extrato", a) != _statement_identity("extrato", b)


def test_card_charge_is_debit_and_refund_is_credit_on_both_paths():
    assert tx_sign("CREDIT", Decimal("10")) == "debit"
    assert tx_sign("CREDIT", Decimal("-10")) == "credit"
    assert tx_sign("BANK", Decimal("10")) == "credit"
    assert tx_sign("BANK", Decimal("-10")) == "debit"

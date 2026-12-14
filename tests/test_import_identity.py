from datetime import date
from decimal import Decimal

from types import SimpleNamespace

from ofin.import_pdfs import _statement_identity, apply_overrides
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


def test_reimport_keeps_manual_categorization():
    rows = [
        {"id": "a", "mega": "utilidades", "category": "boleto", "rule_id": 7, "raw": {"is_internal": False}},
        {"id": "b", "mega": "alimentacao", "category": "mercado", "rule_id": 3, "raw": {"is_internal": False}},
        {"id": "c", "mega": "pix_out", "category": "pix_pessoa", "rule_id": 2, "raw": {"is_internal": False, "is_sweep": True}},
    ]
    overrides = {
        "a": SimpleNamespace(mega="moradia", category="aluguel", is_internal=None),
        "c": SimpleNamespace(mega="internal", category=None, is_internal=True),
    }
    apply_overrides(rows, overrides)
    assert (rows[0]["mega"], rows[0]["category"], rows[0]["rule_id"]) == ("moradia", "aluguel", None)
    assert (rows[1]["mega"], rows[1]["rule_id"]) == ("alimentacao", 3)
    assert (rows[2]["mega"], rows[2]["category"], rows[2]["raw"]["is_internal"]) == ("internal", "pix_pessoa", False)

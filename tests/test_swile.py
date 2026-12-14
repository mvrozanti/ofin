from datetime import date, datetime
from decimal import Decimal

from ofin.parsers.categorize_engine import _classify_benefit
from ofin.parsers.swile_v1 import _MOVE_RE, SwileParseResult, SwileSummary, SwileTx, is_swile
from ofin.parsers.validators import validate_swile


def test_detects_swile_statement_and_not_itau():
    assert is_swile("Swile – Extrato\nPeríodo: 01/01/2026 – 13/12/2026\nID de movimentação Data e hora Valor")
    assert not is_swile("extrato mensal ag 0001 cc 00000-0\nCOMPRA SWILE RESTAURANTE")


def test_movement_row_parses_thousands_and_kind():
    m = _MOVE_RE.match("10000000001 29/10/2026, 03:01:28 1.234,00 Crédito")
    assert m and m.group(4) == "1.234,00" and m.group(5) == "Crédito"
    assert _MOVE_RE.match("10000000002 01/11/2026, 23:07:21 12,77 Débito")


def test_benefit_wallet_is_always_food():
    assert _classify_benefit("CREDITO DE BENEFICIO SWILE", "credito de beneficio swile", "credit")[:2] == ("renda", "vale_refeicao")
    assert _classify_benefit("ESTORNO", "estorno", "credit")[:2] == ("alimentacao", "alimentacao")
    assert _classify_benefit("99Food *Some Place", "99food *some place", "debit")[:2] == ("alimentacao", "delivery")
    assert _classify_benefit("PG *UNKNOWN SHOP", "pg *unknown shop", "debit")[0] == "alimentacao"


def _tx(mid, amount, desc="IFD*X"):
    when = date(2026, 3, 11)
    return SwileTx(mid, when, datetime(2026, 3, 11, 3, 0), Decimal(amount), "Refeição e Alimentação", desc, "raw")


def test_validator_flags_misaligned_columns_and_negative_balance():
    s = SwileSummary(n_movements=3, n_descriptions=2, min_running_balance=Decimal("-5"), period_from=date(2026, 1, 1))
    codes = {w.code for w in validate_swile(SwileParseResult(s, [_tx("1", "-5"), _tx("1", "-1")]))}
    assert codes == {"swile.colunas_desalinhadas", "swile.saldo_anterior", "swile.id_repetido"}


def test_clean_statement_has_no_warnings():
    s = SwileSummary(n_movements=2, n_descriptions=2)
    assert validate_swile(SwileParseResult(s, [_tx("1", "10"), _tx("2", "-10")])) == []

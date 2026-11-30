import pytest
from fastapi import HTTPException

from ofin.routes.app import LEGACY, MONTH_RE, PLAN_KINDS, _rule_fields


def test_internal_rule_forces_internal_mega():
    f = _rule_fields({"pattern": "PIX TRANSF X", "mega": "renda", "category": "transferencia_propria", "is_internal": True})
    assert f["mega"] == "internal"
    assert f["pattern"] == "pix transf x"
    assert f["priority"] == 100


def test_rule_requires_pattern_and_category():
    with pytest.raises(HTTPException):
        _rule_fields({"pattern": " ", "mega": "outros", "category": "x"})
    with pytest.raises(HTTPException):
        _rule_fields({"pattern": "abc", "mega": "outros", "category": ""})


def test_invalid_regex_is_rejected():
    with pytest.raises(HTTPException):
        _rule_fields({"pattern": "(abc", "pattern_type": "regex", "mega": "outros", "category": "x"})


def test_month_key_validation():
    assert MONTH_RE.match("2026-10")
    assert not MONTH_RE.match("2026-13")
    assert not MONTH_RE.match("26-10")


def test_old_pages_redirect_to_new_tabs():
    assert LEGACY["/transactions"] == "/lancamentos"
    assert LEGACY["/sankey"] == LEGACY["/savings"] == "/fluxo"
    assert LEGACY["/rules"] == "/regras"
    assert LEGACY["/documents"] == "/documentos"


def test_plan_kinds_are_unique():
    kinds = [k for k, _ in PLAN_KINDS.values()]
    assert len(kinds) == len(set(kinds))

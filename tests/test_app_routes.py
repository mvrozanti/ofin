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


def test_old_pages_redirect_to_what_replaced_them():
    assert LEGACY["/transactions"] == "/lancamentos"
    assert LEGACY["/sankey"] == LEGACY["/savings"] == LEGACY["/fluxo"] == "/perguntas/fluxo"
    assert LEGACY["/rules"] == LEGACY["/regras"] == "/dados/regras"
    assert LEGACY["/documents"] == LEGACY["/documentos"] == "/dados"
    assert LEGACY["/caixa"] == "/perguntas/pendencias"


def test_plan_kinds_are_unique():
    kinds = [k for k, _ in PLAN_KINDS.values()]
    assert len(kinds) == len(set(kinds))


def test_regex_keeps_case_so_escapes_survive():
    f = _rule_fields({"pattern": r"^TED \S+ X", "pattern_type": "regex", "mega": "outros", "category": "x"})
    assert f["pattern"] == r"^TED \S+ X"
    g = _rule_fields({"pattern": "ABC", "mega": "outros", "category": "x"})
    assert g["pattern"] == "abc"


def test_unticking_internal_needs_a_group():
    with pytest.raises(HTTPException):
        _rule_fields({"pattern": "abc", "mega": "internal", "category": "x", "is_internal": False})


@pytest.mark.parametrize("bad", [{"sign": "both"}, {"account_type": "conta"}, {"priority": "alta"}])
def test_rule_rejects_bad_fields(bad):
    with pytest.raises(HTTPException):
        _rule_fields({"pattern": "abc", "mega": "outros", "category": "x", **bad})


def test_money_parsing():
    from decimal import Decimal

    from ofin.routes.app import _money

    assert _money("1,5") == Decimal("1.5")
    assert _money(2000) == Decimal("2000")
    for bad in ("abc", "-1", "nan", "inf"):
        with pytest.raises(HTTPException):
            _money(bad)


def test_engine_regex_is_not_lowercased():
    from types import SimpleNamespace

    from ofin.parsers.categorize_engine import _compile

    rule = SimpleNamespace(id=1, pattern_type="regex", pattern=r"\S+ x", account_type=None, sign=None, mega="outros", category="x", is_internal=False, priority=1)
    c = _compile(rule)
    assert c.compiled_re.search("abc x")
    assert not c.compiled_re.search("   x")


def _client(monkeypatch, authed):
    import ofin.main as main
    from fastapi.testclient import TestClient
    from ofin.auth import AuthState

    async def fake(cookie):
        return AuthState(authed=authed, user="t" if authed else None)

    monkeypatch.setattr(main, "probe", fake)
    return TestClient(main.app)


def test_login_rejects_lookalike_host(monkeypatch):
    from urllib.parse import quote

    c = _client(monkeypatch, False)
    r = c.get("/login", params={"rd": "https://ofin.mvr.ac.evil.com/x"}, follow_redirects=False)
    assert r.status_code == 302
    assert quote("https://ofin.mvr.ac/", safe="") in r.headers["location"]
    r = c.get("/login", params={"rd": "https://ofin.mvr.ac/m/2026-10"}, follow_redirects=False)
    assert quote("https://ofin.mvr.ac/m/2026-10", safe="") in r.headers["location"]


def test_cross_origin_writes_are_refused(monkeypatch):
    c = _client(monkeypatch, True)
    r = c.post("/api/recategorize", headers={"origin": "https://evil.mvr.ac"})
    assert r.status_code == 403
    assert r.json()["error"] == "cross_origin"


def test_snapshot_endpoint_validates_input(monkeypatch):
    from datetime import date
    from decimal import Decimal

    from ofin.routes.app import _snapshot_fields

    f = _snapshot_fields({"source": " BTG ", "asset": "cdb", "value_brl": "4000", "taken_at": "2026-11-30"})
    assert f == {"source": "btg", "asset": "CDB", "value_brl": Decimal("4000.00"), "taken_at": date(2026, 11, 30), "note": None}
    good = {"source": "btg", "asset": "CDB", "value_brl": "4000.00", "taken_at": "2026-11-30"}
    bad_inputs = [
        {"source": ""}, {"source": "b t g"}, {"value_brl": "abc"}, {"value_brl": -5}, {"value_brl": None},
        {"value_brl": "nan"}, {"value_brl": "1e20"}, {"taken_at": "30/11/2026"}, {"taken_at": None}, {"taken_at": "2999-01-01"},
    ]
    for bad in bad_inputs:
        with pytest.raises(HTTPException) as e:
            _snapshot_fields({**good, **bad})
        assert e.value.status_code == 400
    c = _client(monkeypatch, True)
    for bad in bad_inputs:
        r = c.post("/api/snapshots", json={**good, **bad})
        assert r.status_code == 400, bad
    assert c.post("/api/snapshots", json=good, headers={"origin": "https://evil.mvr.ac"}).status_code == 403

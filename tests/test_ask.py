import pytest

from ofin.routes.ask import SQL_SYSTEM, parse_plan


def test_plan_reads_the_json_the_model_returns():
    sql, why = parse_plan('{"sql": "SELECT mes, sobrou FROM meses;", "explicacao": "sobra por mês"}')
    assert sql == "SELECT mes, sobrou FROM meses"
    assert why == "sobra por mês"


def test_plan_tolerates_a_fenced_reply():
    sql, _ = parse_plan('```json\n{"sql": "WITH x AS (SELECT 1) SELECT * FROM x", "explicacao": "x"}\n```')
    assert sql.startswith("WITH")


def test_plan_without_sql_is_an_answer_of_its_own():
    sql, why = parse_plan('{"sql": null, "explicacao": "não tem dado de imposto"}')
    assert sql is None and "imposto" in why


@pytest.mark.parametrize("reply", ['{"sql": "DELETE FROM lancamentos", "explicacao": ""}', '{"sql": "DROP TABLE meses", "explicacao": ""}', '{"sql": "WITH x AS (SELECT 1) DELETE FROM lancamentos", "explicacao": ""}', "não sei", "{}x"])
def test_plan_refuses_anything_but_a_read(reply):
    if reply == "{}x":
        assert parse_plan(reply) == (None, "")
        return
    with pytest.raises(ValueError):
        parse_plan(reply)


def test_words_inside_a_search_are_not_writes():
    sql, _ = parse_plan('{"sql": "SELECT * FROM lancamentos WHERE descricao LIKE \'%drop%\'", "explicacao": ""}')
    assert sql.startswith("SELECT")


def test_the_compose_variable_reaches_the_setting(monkeypatch):
    from ofin.config import Settings

    monkeypatch.setenv("OFIN_ASK_URL", "http://desktop:6692/ask")
    assert Settings().ask_url == "http://desktop:6692/ask"


def test_prompt_has_every_placeholder_filled():
    filled = SQL_SYSTEM.replace("{today}", "2026-12-14").replace("{latest}", "2026-11").replace("{schema}", "TABLE meses")
    assert "{" not in filled.replace('{"sql"', "").replace("{\"", "")

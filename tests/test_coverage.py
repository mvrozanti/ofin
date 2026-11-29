from datetime import date

from ofin.coverage import month_coverage, pending_downloads, render


def test_month_needs_extrato_and_faturas_closing_in_it_and_the_next():
    extratos = {(2026, 9), (2026, 10)}
    faturas = {(2026, 9), (2026, 10)}
    cov = {c.month: c for c in month_coverage(extratos, faturas)}
    assert cov[(2026, 9)].complete
    assert cov[(2026, 10)].missing == (("fatura_seguinte", (2026, 11)),)


def test_months_without_card_data_are_incomplete():
    cov = month_coverage({(2025, 2), (2025, 3), (2025, 4)}, {(2025, 4), (2025, 5)})
    assert [c.kinds for c in cov] == [
        ("fatura_mes", "fatura_seguinte"),
        ("fatura_mes",),
        (),
    ]


def test_pending_lists_closed_fatura_and_finished_months_only():
    pending = pending_downloads({(2026, 10)}, {(2026, 10)}, date(2026, 11, 14), date(2026, 11, 29))
    assert pending == ["fatura que fecha em 14/11/2026 (já fechou)"]


def test_pending_includes_finished_extrato_months():
    pending = pending_downloads({(2026, 9)}, {(2026, 10)}, date(2026, 11, 14), date(2026, 11, 10))
    assert pending == ["extrato 2026-10 (mês já fechou)"]


def test_render_groups_runs_and_names_what_is_missing():
    cov = month_coverage({(2026, 8), (2026, 9), (2026, 10)}, {(2026, 8), (2026, 9), (2026, 10)})
    text = render(cov, ["fatura que fecha em 14/11/2026 (já fechou)"])
    assert "2026-08 → 2026-09" in text and "completo (2 meses)" in text
    assert "2026-10" in text and "fatura que fecha em 2026-11" in text
    assert "14/11/2026" in text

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


def test_notice_only_lists_months_inside_the_filter():
    from ofin.coverage import notice_lines

    cov = month_coverage({(2025, 2), (2025, 3), (2026, 9), (2026, 10)}, {(2025, 4), (2026, 9), (2026, 10)})
    incomplete = [c for c in cov if not c.complete]
    lines = notice_lines(incomplete, date(2026, 9, 1), date(2026, 10, 31))
    assert lines == ["2026-10: falta a fatura que fecha em 2026-11: gastos no cartão a partir de ~13/10 não aparecem"]


def test_notice_groups_months_without_card_data():
    from ofin.coverage import notice_lines

    extratos = {(2021, 10), (2021, 11), (2021, 12), (2022, 1)}
    cov = [c for c in month_coverage(extratos, {(2022, 1), (2022, 2)}) if not c.complete]
    assert notice_lines(cov, None, None) == [
        "2021-10 → 2021-11 (2 meses): sem dados do cartão",
        "2021-12: falta a fatura que fecha em 2021-12: gastos no cartão até ~12/12 não aparecem",
    ]


def test_month_reason_names_the_gap():
    from ofin.coverage import month_reason

    cov = [c for c in month_coverage({(2026, 10)}, {(2026, 10)}) if not c.complete]
    assert month_reason(cov, "2026-10").startswith("falta a fatura que fecha em 2026-11")
    assert month_reason(cov, "2026-09") is None

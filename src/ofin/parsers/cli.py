from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

from .ingest import dry_run_dir, ingest_path


def _dump_json(obj, path: str | None) -> None:
    text = json.dumps(obj, indent=2, ensure_ascii=False, default=str)
    if path:
        Path(path).write_text(text)
    else:
        print(text)


def _short_summary(report: dict) -> str:
    by_doc = report.get("doc_type_counts", {})
    by_sev = report.get("warnings_by_severity", {})
    return (
        f"docs total={report.get('total_pdfs')} "
        f"extrato={by_doc.get('extrato', 0)} fatura={by_doc.get('fatura', 0)} swile={by_doc.get('swile', 0)} unknown={by_doc.get('unknown', 0)}  "
        f"warn err={by_sev.get('error', 0)} warn={by_sev.get('warn', 0)} info={by_sev.get('info', 0)}"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser("ofin.parsers")
    sub = parser.add_subparsers(dest="cmd", required=True)

    ingest = sub.add_parser("ingest", help="parse one PDF (debug, no DB)")
    ingest.add_argument("path")
    ingest.add_argument("--json", help="write JSON to this path (else stdout)", default=None)

    dryrun = sub.add_parser("dry-run", help="parse all PDFs in a directory (no DB)")
    dryrun.add_argument("directory")
    dryrun.add_argument("--json", help="write full JSON report here", default=None)
    dryrun.add_argument("--brief", action="store_true", help="print per-doc table to stdout")

    commit = sub.add_parser("commit", help="parse + write to DB (requires DATABASE_URL)")
    commit.add_argument("directory")

    sub.add_parser("coverage", help="which months are complete (requires DATABASE_URL)")

    args = parser.parse_args(argv)

    if args.cmd == "ingest":
        result = ingest_path(args.path)
        _dump_json(result, args.json)
        return 0

    if args.cmd == "dry-run":
        report = dry_run_dir(args.directory)
        if args.json:
            _dump_json(report, args.json)
        print(_short_summary(report))
        if args.brief:
            for d in report["docs"]:
                err = sum(1 for w in d.get("warnings", []) if w.get("severity") == "error")
                warn = sum(1 for w in d.get("warnings", []) if w.get("severity") == "warn")
                name = Path(d["source_path"]).name
                period = ""
                summ = d.get("summary") or {}
                if d.get("doc_type") == "extrato":
                    period = f"{summ.get('period_year')}-{int(summ.get('period_month') or 0):02d}"
                elif d.get("doc_type") == "fatura":
                    period = summ.get("posting_date") or ""
                elif d.get("doc_type") == "swile":
                    period = f"{summ.get('period_from')}..{summ.get('period_to')}"
                print(f"  {d.get('doc_type', '?'):8s} {period:12s}  err={err} warn={warn}  {name}")
        return 0

    if args.cmd == "commit":
        result, report = asyncio.run(_commit(args.directory))
        counts = result.get("counts", {})
        print(json.dumps(counts, indent=2))
        for r in result.get("results", []):
            name = Path(r.get("path") or "").name
            if r.get("type") == "duplicate":
                print(f"  duplicado (ignorado): {name} = {r['doc_type']} {r['period']} já importado de {r['kept']}")
            elif r.get("type") == "conflict":
                print(f"  CONFLITO (ignorado): {name} ≠ {r['doc_type']} {r['period']} de {r['kept']} — mesmo período, totais diferentes")
            elif r.get("type") == "error":
                print(f"  ERRO: {name}: {r.get('error')}")
            elif r.get("warnings"):
                print(f"  avisos: {name} ({r.get('type')}): {r['warnings']} — conferir /documents")
        print()
        print(report)
        return 1 if counts.get("conflict") or counts.get("error") else 0

    if args.cmd == "coverage":
        print(asyncio.run(_coverage()))
        return 0

    return 2


async def _coverage() -> str:
    from ..coverage import coverage_report
    from ..db import session
    async with session() as s:
        return await coverage_report(s)


async def _commit(directory: str) -> tuple[dict, str]:
    from ..import_pdfs import import_directory
    result = await import_directory(directory)
    return result, await _coverage()


if __name__ == "__main__":
    sys.exit(main())

"""Check the generated item facts against Blizzard's item API.

Usage (from ``apps/mygamingassistant/backend``; needs ``BLIZZARD_CLIENT_ID`` /
``BLIZZARD_CLIENT_SECRET``)::

    python -m scripts.wow_verify.build            # fails on anything not already recorded
    python -m scripts.wow_verify.build --accept   # record it (only while the API is older than the client)

Run after the generators. It writes ``data/verification/{source}.json``, which
CI requires to match the generated files, so data can't change without being
checked again. See ``compare.py`` for what a difference means.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
from datetime import UTC, date, datetime
from pathlib import Path

from app.core.config import settings
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_verify.api_facts import api_facts
from scripts.wow_verify.claims import SOURCES
from scripts.wow_verify.compare import api_is_older, compare, unrecorded
from scripts.wow_verify.comparison import Comparison
from scripts.wow_verify.item_api import ForeverItemApi
from scripts.wow_verify.item_lookup_error import ItemLookupError
from scripts.wow_verify.manifest import read_manifest, read_source, write_manifest

SHOWN = 20


def report(key: str, problems: Comparison) -> str:
    """The first few problems of a source, by item id."""
    lines = [f"{key}: {len(problems.missing)} items missing from the API, {len(problems.differs)} items differ"]
    lines += [f"  missing: {item_id}" for item_id in problems.missing[:SHOWN]]
    for item_id, fields in list(problems.differs.items())[:SHOWN]:
        lines += [f"  {item_id} {field}: site {shown!r}, API {said!r}" for field, (shown, said) in fields.items()]
    return "\n".join(lines)


async def verify(api: ForeverItemApi, data_dir: Path, *, accept: bool, today: date) -> list[str]:
    """Check every source and write the manifests that pass; returns a report for each that fails."""
    sources = [(source, *read_source(data_dir, source)) for source in SOURCES]
    answers = await api.fetch({item_id for _source, _build, claims in sources for item_id in claims})
    facts = {i: None if body is None else api_facts(body) for i, body in answers.items.items()}
    failures: list[str] = []
    for source, client_build, claims in sources:
        found = compare(claims, facts)
        older = api_is_older(answers.api_build, client_build)
        problems = unrecorded(found, read_manifest(data_dir, source.key)) if older else found
        if (problems.missing or problems.differs) and not (accept and older):
            why = (
                f"API build {answers.api_build} is older than client build {client_build}: look at these, then --accept"
                if older else
                f"API build {answers.api_build} is not older than client build {client_build}: fix the data"
            )
            failures.append(f"{report(source.key, problems)}\n  {why}")
            continue
        write_manifest(
            data_dir, source.key, api_build=answers.api_build, client_build=client_build,
            claims=claims, found=found, verified_on=today,
        )
        print(
            f"{source.key}: {len(claims) - len(found.missing) - len(found.differs):,} of {len(claims):,} confirmed, "
            f"{len(found.differs):,} differ, {len(found.missing):,} not in the API (build {answers.api_build})"
        )
    return failures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check WoW Forever item facts against Blizzard's item API.")
    parser.add_argument("--accept", action="store_true", help="record differences an older API build explains")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(message)s")
    try:
        api = ForeverItemApi(settings.blizzard_client_id, settings.blizzard_client_secret)
        failures = asyncio.run(verify(api, WOW_DATA_DIR, accept=args.accept, today=datetime.now(UTC).date()))
    except ItemLookupError as exc:
        print(f"Blizzard item API: {exc.summary()}")
        return 1
    for failure in failures:
        print(failure)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())

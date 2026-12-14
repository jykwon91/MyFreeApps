"""The dataset provenance record: complete, current and honest about what it doesn't know."""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_provenance import build
from scripts.wow_provenance.build import NOT_RECORDED, RECORD_NAME, SOURCES, build_record, dataset_name, render

COMMITTED = json.loads((WOW_DATA_DIR / RECORD_NAME).read_text(encoding="utf-8"))


def test_the_committed_record_is_current() -> None:
    assert (WOW_DATA_DIR / RECORD_NAME).read_text(encoding="utf-8") == render(build_record()), (
        "run `python -m scripts.wow_provenance` and commit the result"
    )


def test_the_record_is_deterministic() -> None:
    assert render(build_record()) == render(build_record())


def test_every_data_file_belongs_to_a_dataset() -> None:
    covered = {row["name"] for row in COMMITTED["datasets"]}
    files = {dataset_name(p) for p in build._json_files(WOW_DATA_DIR)}
    assert files == covered


def test_every_dataset_names_its_source_and_build() -> None:
    for row in COMMITTED["datasets"]:
        assert row["source"] in SOURCES, row["name"]
        if row["source"] == build.HAND_WRITTEN:
            assert row["builtFrom"] is None and row["builtFromBasis"] == "none", row["name"]
        elif row["builtFromBasis"] == NOT_RECORDED:
            assert row["builtFrom"] is None and row["sourceNote"], row["name"]
        else:
            assert row["builtFrom"], row["name"]
            assert row["builtFromBasis"], row["name"]


def test_a_classic_fallback_says_there_is_no_forever_client_table() -> None:
    fallbacks = [r for r in COMMITTED["datasets"] if r["role"] == build.CLASSIC_FALLBACK]
    assert fallbacks
    assert all(r["foreverSource"] == build.NO_CLIENT_TABLE for r in fallbacks)
    assert COMMITTED["foreverTableCheck"]["tablesNotFound"]


def test_the_newest_known_build_is_never_older_than_the_pinned_one() -> None:
    pinned = COMMITTED["pinnedClientBuild"].split(".")
    newest = COMMITTED["newestKnownClientBuild"].split(".")
    assert [int(p) for p in newest] >= [int(p) for p in pinned]


def test_the_item_check_is_on_the_items_dataset() -> None:
    items = next(r for r in COMMITTED["datasets"] if r["name"] == "items/items.json")
    assert items["verifiedAgainst"]["apiBuild"]
    assert items["verifiedAgainst"]["verifiedOn"]


def test_a_dataset_with_no_declared_source_stops_the_build(tmp_path: Path) -> None:
    shutil.copytree(WOW_DATA_DIR, tmp_path / "data", ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    (tmp_path / "data" / "mystery.json").write_text('{"rows": []}', encoding="utf-8")
    with pytest.raises(SystemExit, match="mystery.json"):
        build_record(tmp_path / "data")

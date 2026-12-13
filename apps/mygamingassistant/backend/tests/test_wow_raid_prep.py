"""The Raid preparation page's data: built from the bot's consumable selector and checked against Blizzard."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from scripts.wow_raid_prep import build, spec

DATA = Path(__file__).resolve().parents[2] / "api-client" / "src" / "wow" / "data" / "raidPrep" / "raidPrep.json"


def _data() -> dict:
    return json.loads(DATA.read_text(encoding="utf-8"))


def test_committed_consumables_match_the_selector() -> None:
    consumables, names = build.consumables_by_raid()
    data = _data()
    assert data["consumables"] == consumables, "run python -m scripts.wow_raid_prep.build"
    assert {int(i): r["name"] for i, r in data["items"].items()} == names


def test_committed_attunement_matches_the_spec() -> None:
    steps = {side: [(s["questId"], s["title"]) for s in rows] for side, rows in _data()["attunement"].items()}
    assert steps == spec.ONYXIA_ATTUNEMENT


class _Api:
    def __init__(self, title: str) -> None:
        self.title = title

    def find(self, path: str) -> dict:
        return {"title": self.title, "_links": {"self": {"href": "https://x/?namespace=static-1.60.1_70399-forever-us"}}}


def test_a_title_blizzard_disagrees_with_stops_the_build() -> None:
    with pytest.raises(SystemExit, match="Blizzard says 'Something else'"):
        build.check_attunement(_Api("Something else"))  # type: ignore[arg-type]

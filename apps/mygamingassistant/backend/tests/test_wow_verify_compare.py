"""What the item verification claims, how it reads the API, and when it fails."""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from scripts.wow_verify.api_facts import api_facts
from scripts.wow_verify.build import verify
from scripts.wow_verify.claims import SOURCES, item_claims, vendor_claims
from scripts.wow_verify.item_answers import ItemAnswers
from scripts.wow_verify.manifest import read_manifest

OLDER, SAME = "1.60.1.70399", "1.60.1.71037"
CLIENT = "1.60.1.71037"
VENDOR = next(s for s in SOURCES if s.key == "vendorItems")


def body(price: int = 56764, reputation: bool = True) -> dict[str, Any]:
    """A trimmed real answer: Highlander's Plate Girdle (20041), with bonus armor added."""
    preview: dict[str, Any] = {
        "armor": {"value": 369},
        "stats": [
            {"type": {"type": "STRENGTH"}, "value": 17},
            {"type": {"type": "CRIT_RATING"}, "value": 14},
            {"type": {"type": "EXTRA_ARMOR"}, "value": 30},
            {"display": {"display_string": "+4 to All Resistances"}},
        ],
        "requirements": {},
    }
    if reputation:
        preview["requirements"]["reputation"] = {
            "faction": {"name": "The League of Arathor"}, "min_reputation_level": 5,
        }
    return {
        "name": "Highlander's Plate Girdle", "quality": {"type": "RARE"}, "level": 63, "required_level": 58,
        "inventory_type": {"type": "WAIST"}, "purchase_price": price, "preview_item": preview,
    }


def test_an_api_answer_reads_like_the_site_data() -> None:
    assert api_facts(body()) == {
        "name": "Highlander's Plate Girdle", "quality": "rare", "slot": "waist", "itemLevel": 63,
        "requiredLevel": 58, "armor": 399, "weapon": None, "stats": {"strength": 17, "crit_rating": 14},
        "price": 56764, "reputation": ["The League of Arathor", "Honored"],
    }


def test_ammunition_has_damage_but_no_weapon_line() -> None:
    """A trimmed real answer: Thorium Headed Arrow (18042) lists damage and no attack speed."""
    answer = body()
    answer["preview_item"]["weapon"] = {"damage": {"min_value": 17, "max_value": 18}}
    assert api_facts(answer)["weapon"] is None


def test_vendor_claims_name_the_standing() -> None:
    document = {
        "standings": ["Hated", "Hostile", "Unfriendly", "Neutral", "Friendly", "Honored"],
        "items": {"20041": [56764, "The League of Arathor", 5], "4765": [2877, "", 0]},
    }
    assert vendor_claims([document]) == {
        20041: {"price": 56764, "reputation": ["The League of Arathor", "Honored"]},
        4765: {"price": 2877, "reputation": None},
    }


def test_damage_the_site_does_not_show_is_not_claimed() -> None:
    columns = ["id", "name", "quality", "slot", "itemType", "itemLevel", "requiredLevel", "armor", "weapon",
               "stats", "classes", "damageUnknown"]
    row = [1, "Staff", "rare", "two_hand", "Staff", 60, 55, None, None, {}, None, 1]
    assert "weapon" not in item_claims([{"columns": columns, "items": [row]}])[1]


class FakeApi:
    def __init__(self, build: str, items: dict[int, dict[str, Any] | None]) -> None:
        self.answers = ItemAnswers(api_build=build, items=items)

    async def fetch(self, _ids: object) -> ItemAnswers:
        return self.answers


@pytest.fixture
def data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A data folder holding only a vendor file."""
    monkeypatch.setattr("scripts.wow_verify.build.SOURCES", (VENDOR,))
    (tmp_path / "vendors").mkdir()
    (tmp_path / "vendors" / "vendorItems.json").write_text(json.dumps({
        "clientBuild": CLIENT,
        "standings": ["Hated", "Hostile", "Unfriendly", "Neutral", "Friendly", "Honored"],
        "items": {"20041": [56764, "The League of Arathor", 5]},
    }), encoding="utf-8")
    return tmp_path


async def run(data_dir: Path, build: str, item: dict[str, Any] | None, *, accept: bool = False) -> list[str]:
    return await verify(FakeApi(build, {20041: item}), data_dir, accept=accept, today=date(2026, 12, 13))


async def test_matching_facts_are_recorded_with_the_build(data_dir: Path) -> None:
    assert await run(data_dir, OLDER, body()) == []
    manifest = read_manifest(data_dir, "vendorItems")
    assert manifest is not None
    assert (manifest["apiBuild"], manifest["clientBuild"], manifest["checked"]) == (OLDER, CLIENT, 1)
    assert (manifest["missing"], manifest["differs"]) == ([], {})


@pytest.mark.parametrize("item", [body(price=1), body(reputation=False), None], ids=["price", "reputation", "missing"])
@pytest.mark.parametrize("build", [OLDER, SAME])
async def test_a_mismatch_or_missing_item_fails(data_dir: Path, build: str, item: dict[str, Any] | None) -> None:
    failures = await run(data_dir, build, item)
    assert len(failures) == 1 and "20041" in failures[0]
    assert read_manifest(data_dir, "vendorItems") is None


async def test_an_older_api_difference_can_be_recorded_and_then_passes(data_dir: Path) -> None:
    assert await run(data_dir, OLDER, body(price=1), accept=True) == []
    assert read_manifest(data_dir, "vendorItems")["differs"] == {"20041": {"price": [56764, 1]}}
    assert await run(data_dir, OLDER, body(price=1)) == []


async def test_a_recorded_difference_that_changes_fails_again(data_dir: Path) -> None:
    await run(data_dir, OLDER, body(price=1), accept=True)
    failures = await run(data_dir, OLDER, body(price=2))
    assert "site 56764, API 2" in failures[0]


async def test_an_api_as_new_as_the_client_cannot_be_overruled(data_dir: Path) -> None:
    await run(data_dir, OLDER, body(price=1), accept=True)
    failures = await run(data_dir, SAME, body(price=1), accept=True)
    assert "fix the data" in failures[0]

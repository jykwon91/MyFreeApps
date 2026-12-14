"""Recipe reagents are Forever's with server hotfixes: every committed copy matches the recorded evidence.

``data/wow/recipe_reagents.json`` is the Forever client's SpellReagents table as
wago.tools serves it with hotfixes, for the pinned build, with the URL and the
time it was fetched (``python -m scripts.wow_professions.recipe_reagents``).
Forever changes some recipes only by hotfix, so a generator reading the plain
client file ships Classic-era counts under a "Game files" badge. These tests
fail on any recipe whose reagents differ from that evidence, wherever the
crafting data is copied, and on evidence for another build than the pinned one.
The evidence keeps the table's count-0 slots; a recipe leaves them out.
"""
from __future__ import annotations

import ast
import json
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from typing import Any

from scripts.wow_item_pages.crafted import recrafted_shard
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_professions.build import PROFESSIONS
from scripts.wow_professions.reagents import spell_reagent_slots, spell_reagents
from scripts.wow_professions.recipe_reagents import RECIPE_REAGENTS_FILE, evidence_header, write_evidence
from scripts.wow_world_map.sources import WAGO_BRANCH, WAGO_BUILD, wago_table_url

CRAFTING_DIR = WOW_DATA_DIR / "professions" / "crafting"
SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
MAJOR_MANA_POTION_RECIPE = 17580
DREAMFOIL, ICECAP, CRYSTAL_VIAL = 13463, 13467, 8925
PEARLY_LEGGINGS_RECIPE = 1257423
GREATER_ASTRAL_ESSENCE = 11082

Pairs = list[list[int]]


def _load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


EVIDENCE = _load(RECIPE_REAGENTS_FILE)
EVIDENCE_SLOTS: dict[int, Pairs] = {int(k): v for k, v in EVIDENCE["spells"].items()}
# What a craft takes: the slots with a count above 0.
EVIDENCE_SPELLS: dict[int, Pairs] = {spell: [p for p in slots if p[1] > 0] for spell, slots in EVIDENCE_SLOTS.items()}


def _pairs(reagents: list[dict[str, Any]]) -> Pairs:
    return [[r["id"], r["count"]] for r in reagents]


def _crafting_files() -> dict[str, dict[str, Any]]:
    """Each crafting profession's file and Mining's."""
    return {name: _load(CRAFTING_DIR / f"{name}.json") for name in (*PROFESSIONS, "mining")}


def _recipe_rows(doc: dict[str, Any]) -> Iterator[dict[str, Any]]:
    """Every record of a crafting file that is one recipe spell: recipes, smelts, Mining's smelts and camp items."""
    yield from doc.get("recipes", [])
    smelting = doc.get("smelting", [])
    yield from smelting if isinstance(smelting, list) else []
    if isinstance(smelting, dict):
        yield from (row for rows in smelting.values() for row in rows)
    yield from doc.get("camp", [])


def _mismatches(found: dict[int, Pairs]) -> list[str]:
    return [
        f"spell {spell}: data {pairs}, Forever with hotfixes {EVIDENCE_SPELLS.get(spell, [])}"
        for spell, pairs in sorted(found.items())
        if pairs != EVIDENCE_SPELLS.get(spell, [])
    ]


def test_evidence_is_for_the_pinned_build_with_hotfixes() -> None:
    assert EVIDENCE["table"] == "SpellReagents"
    assert (EVIDENCE["branch"], EVIDENCE["clientBuild"]) == (WAGO_BRANCH, WAGO_BUILD)
    assert EVIDENCE["hotfixes"] is True
    assert EVIDENCE["url"] == wago_table_url("SpellReagents", branch=WAGO_BRANCH, build=WAGO_BUILD, hotfixes=True)
    assert "useHotfixes=1" in EVIDENCE["url"]
    assert datetime.fromisoformat(EVIDENCE["fetchedAt"]).tzinfo is not None


def test_major_mana_potion_takes_2_dreamfoil_1_icecap_1_crystal_vial() -> None:
    """Forever hotfixed it down from Classic's 3 Dreamfoil, 2 Icecap (still in the client file)."""
    expected = [[DREAMFOIL, 2], [ICECAP, 1], [CRYSTAL_VIAL, 1]]
    assert EVIDENCE_SLOTS[MAJOR_MANA_POTION_RECIPE] == expected
    alchemy = {r["spell"]: r for r in _load(CRAFTING_DIR / "alchemy.json")["recipes"]}
    assert _pairs(alchemy[MAJOR_MANA_POTION_RECIPE]["reagents"]) == expected
    assert _pairs(alchemy[MAJOR_MANA_POTION_RECIPE]["classic"]["reagents"]) == [[DREAMFOIL, 3], [ICECAP, 2], [CRYSTAL_VIAL, 1]]


def test_a_reagent_hotfixed_to_count_0_is_left_off_the_recipe() -> None:
    """Pearly Leggings: the client file asks 3 Greater Astral Essence, Forever's hotfix 0."""
    assert [GREATER_ASTRAL_ESSENCE, 0] in EVIDENCE_SLOTS[PEARLY_LEGGINGS_RECIPE]
    tailoring = {r["spell"]: r for r in _load(CRAFTING_DIR / "tailoring.json")["recipes"]}
    assert GREATER_ASTRAL_ESSENCE not in {r["id"] for r in tailoring[PEARLY_LEGGINGS_RECIPE]["reagents"]}


def test_every_crafting_recipe_has_forevers_hotfixed_reagents() -> None:
    found = {row["spell"]: _pairs(row["reagents"]) for doc in _crafting_files().values() for row in _recipe_rows(doc)}
    assert len(found) > 2000
    assert _mismatches(found) == []


def test_every_maker_record_is_one_of_its_items_recipes() -> None:
    """``makers`` (the other professions' reagents a file prices) copy a recipe's reagents."""
    by_item: dict[int, list[Pairs]] = {}
    files = _crafting_files()
    for doc in files.values():
        for row in _recipe_rows(doc):
            if creates := row.get("creates"):
                by_item.setdefault(creates["id"], []).append(_pairs(row["reagents"]))
    for name, doc in files.items():
        for item, maker in doc.get("makers", {}).items():
            assert _pairs(maker["reagents"]) in by_item[int(item)], f"{name} makers[{item}]"


def test_recipe_item_tooltips_list_the_hotfixed_reagents() -> None:
    taught = {
        row["learn"]["itemId"]: row["spell"]
        for name in PROFESSIONS
        for row in _load(CRAFTING_DIR / f"{name}.json")["recipes"]
        if row["learn"].get("itemId")
    }
    items = _load(CRAFTING_DIR / "recipeItems.json")["items"]
    found = {taught[int(item)]: row[6] for item, row in items.items()}
    assert _mismatches(found) == []


def test_item_pages_list_the_hotfixed_reagents() -> None:
    found: dict[int, Pairs] = {}
    for path in sorted((WOW_DATA_DIR / "items" / "pages").glob("[0-9][0-9].json")):
        for fact in _load(path)["facts"].values():
            for row in fact.get("crafted", []):
                found[row[2]] = [[r[0], r[1]] for r in row[4]]
    assert len(found) > 1000
    assert _mismatches(found) == []


def test_cooldown_crafts_list_the_hotfixed_reagents() -> None:
    crafts = _load(WOW_DATA_DIR / "advisor" / "cooldownCrafts.json")["crafts"]
    assert _mismatches({c["spell"]: _pairs(c["reagents"]) for c in crafts}) == []


def test_spell_reagents_keeps_slot_order_and_drops_empty_and_count_0_slots() -> None:
    row = {"SpellID": "17580", **{f"Reagent_{i}": "0" for i in range(8)}, **{f"ReagentCount_{i}": "0" for i in range(8)}}
    row.update({"Reagent_0": "13463", "ReagentCount_0": "2", "Reagent_1": "13467", "ReagentCount_1": "1",
                "Reagent_3": "8925", "ReagentCount_3": "1", "Reagent_4": "11082", "ReagentCount_4": "0"})
    assert spell_reagents([row]) == {17580: [(13463, 2), (13467, 1), (8925, 1)]}
    assert spell_reagent_slots([row]) == {17580: [(13463, 2), (13467, 1), (8925, 1), (11082, 0)]}


def test_evidence_file_round_trips_and_names_one_spell_per_line(tmp_path: Path) -> None:
    path = tmp_path / "recipe_reagents.json"
    header = evidence_header(datetime.fromisoformat("2026-12-14T06:49:12+00:00"))
    write_evidence(path, header, {17580: [(13463, 2), (13467, 1), (8925, 1)], 3275: [(2589, 1)]})
    doc = _load(path)
    assert doc["fetchedAt"] == "2026-12-14T06:49:12+00:00"
    assert doc["spells"] == {"3275": [[2589, 1]], "17580": [[13463, 2], [13467, 1], [8925, 1]]}
    assert '"17580":[[13463,2],[13467,1],[8925,1]]' in path.read_text(encoding="utf-8").splitlines()


def test_recrafted_shard_replaces_crafted_and_keeps_bind_and_price() -> None:
    shard = {
        "shard": 3, "items": [[3, "A"], [67, "B"], [131, "C"]],
        "facts": {"3": {"bind": 1, "crafted": [["old"]]}, "67": {"crafted": [["old"]]}, "131": {"buy": 5}},
    }
    out = recrafted_shard(shard, {131: [["new"]]})
    assert out["items"] == shard["items"]
    assert out["facts"] == {"3": {"bind": 1}, "131": {"buy": 5, "crafted": [["new"]]}}


def _wago_calls(path: Path) -> Iterator[tuple[int, ast.Call]]:
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        name = node.func.id if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) else None
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            name = node.func.attr
        if isinstance(node, ast.Call) and name == "wago_table":
            yield node.lineno, node


def _with_hotfixes(call: ast.Call) -> bool:
    return any(k.arg == "hotfixes" and isinstance(k.value, ast.Constant) and k.value.value is True for k in call.keywords)


def test_the_professions_generators_read_every_client_table_with_hotfixes() -> None:
    plain = [
        f"{path.name}:{line}"
        for path in sorted((SCRIPTS_DIR / "wow_professions").glob("*.py"))
        for line, call in _wago_calls(path)
        if not _with_hotfixes(call)
    ]
    assert plain == []


def test_no_generator_reads_spell_reagents_without_hotfixes() -> None:
    plain = [
        f"{path.relative_to(SCRIPTS_DIR)}:{line}"
        for path in sorted(SCRIPTS_DIR.rglob("*.py"))
        for line, call in _wago_calls(path)
        if call.args and isinstance(call.args[0], ast.Constant) and call.args[0].value == "SpellReagents" and not _with_hotfixes(call)
    ]
    assert plain == []

"""Build the WoW Forever crafting leveling guide data (Tailoring, Enchanting, Alchemy, Blacksmithing,
Leatherworking, Engineering, First Aid).

    python -m scripts.wow_professions.build

Writes, under ``api-client/src/wow/data/professions/crafting/``:

* ``mining.json`` — every Mining recipe that makes something (SkillLine 186):
  the smelts with the forge each needs, and Forever's campsite items, for the
  Mining guide on the Professions page.
* ``<profession>.json`` (one per key of ``PROFESSIONS``) — every recipe in the Forever
  client, read with the server hotfixes wago.tools has collected on top of the
  client file (Forever changes some recipes only that way; ``recipe_reagents`` records what
  was fetched and when): yellow / grey skill, reagents, what it makes (and whether that can
  be disenchanted; for Engineering, the item's tooltip line), how it is learned, and what Forever changed against the
  Classic Era client. Game data © Blizzard Entertainment.
* ``classic/trainerSkills.json`` — the skill a trainer asks before teaching a
  recipe, and ``classic/sources.json`` — where pattern / formula / manual items and
  reagents come from (vendors, drops, dungeon / raid drops, quests, disenchanting). Both are
  server-side, so they come from cmangos classic-db (GPL-3.0, pinned commit)
  and are kept apart with its LICENSE.
* ``classic/disenchantTables.json`` — for the MGA Prices addon's disenchant verdict:
  every disenchantable item's loot-table ID and required Enchanting skill, plus the
  loot tables themselves (each result item with min/max count and chance %).
  ``item_template.DisenchantID`` joined to ``disenchant_loot_template``; same LICENSE.
* ``classic/skinning.json`` — for the Skinning guide: every mob a solo player
  can skin, once per zone it has a pack in (levels, spawns, densest pack, the
  leather it gives most), and the leather each mob level gives (cmangos
  ``skinning_loot_template`` + creature levels; same LICENSE).

The leveling route itself is hand-picked in the frontend
(``data/professions/crafting/*Route.ts``) and checked against these files.
Never hand-edit the JSON; re-run this.
"""
from __future__ import annotations

import json
import shutil
from collections import Counter, defaultdict
from dataclasses import replace

from scripts.wow_food.build import (
    CLASSIC_LICENSE,
    WOW_DATA_DIR,
    load_book,
    load_item_spells,
    load_trainer_skill,
    quest_details,
)
from scripts.wow_food.recipe_sources import (
    MOB_COLUMNS,
    VENDOR_COLUMNS,
    ClassicSources,
    territory_of,
)
from scripts.wow_food.skinning_sources import SKIN_MOB_COLUMNS
from scripts.wow_item_pages.drops import INSTANCE_COLUMNS
from scripts.wow_item_pages.finder import INSTANCE_INFO_COLUMNS
from scripts.wow_items.forever_items import BIND_ON_PICKUP
from scripts.wow_professions.crafts import (
    ACQUIRE_ON_SKILL_LEARN,
    ALCHEMY_SKILL_LINE,
    BLACKSMITHING_SKILL_LINE,
    EFFECT_CREATE_ITEM,
    EFFECT_ENCHANT_ITEM,
    EFFECT_LEARN_SPELL,
    ENCHANTING_SKILL_LINE,
    ENGINEERING_SKILL_LINE,
    FIRST_AID_SKILL_LINE,
    LEATHERWORKING_SKILL_LINE,
    MINING_SKILL_LINE,
    TAILORING_SKILL_LINE,
    TEACHING_PREFIXES,
    ClassicTeaching,
    ClientRecipes,
    Items,
    build_recipes,
    forever_trainer_skill,
    mining_records,
    smelting_for,
    sod_only_spells,
)
from scripts.wow_professions.classic_teaching import load_classic_teaching
from scripts.wow_professions.effects import add_effects, load_enchant_points, mark_camp_objects
from scripts.wow_professions.instance_sources import add_instance_drops
from scripts.wow_professions.reagents import spell_reagents
from scripts.wow_professions.specs import spec_quests, spec_records, trainer_specs
from scripts.wow_world_map.build import write_json
from scripts.wow_world_map.map_art import WorldMapArt
from scripts.wow_world_map.sources import (
    CMANGOS_COMMIT,
    WAGO_BRANCH,
    WAGO_BUILD,
    WAGO_ERA_BRANCH,
    WAGO_ERA_BUILD,
    cmangos_dump,
    wago_table,
)
from scripts.wow_world_map.sql_dump import read_dump
from scripts.wow_world_map.zones import load_zones

DATA_DIR = WOW_DATA_DIR / "professions" / "crafting"
CLASSIC_DIR = DATA_DIR / "classic"
PROFESSIONS = {
    "tailoring": TAILORING_SKILL_LINE,
    "enchanting": ENCHANTING_SKILL_LINE,
    "alchemy": ALCHEMY_SKILL_LINE,
    "blacksmithing": BLACKSMITHING_SKILL_LINE,
    "leatherworking": LEATHERWORKING_SKILL_LINE,
    "engineering": ENGINEERING_SKILL_LINE,
    "firstaid": FIRST_AID_SKILL_LINE,
}
# Professions a miner levels: their file lists the smelts that make the bars they use.
SMELTS_FOR = {"blacksmithing", "engineering"}
# Professions whose items are named for what they do, not what they are, and enchants (no item at all): each recipe carries its tooltip line.
DESCRIBES_FOR = {"engineering", "enchanting"}
# Professions whose recipes make reagents another profession uses ("made by Blacksmithing").
CRAFTING_SKILL_LINES = {
    129: "First Aid", 164: "Blacksmithing", 165: "Leatherworking", 171: "Alchemy", 185: "Cooking", 186: "Mining",
    197: "Tailoring", 202: "Engineering", 333: "Enchanting",
}


# Every client table is read with the server hotfixes wago.tools has collected on top of the file:
# Forever ships many of its recipe changes only that way (Major Mana Potion's reagents, for one).
CLIENT_SOURCE = (
    f"wago.tools DB2 {WAGO_BRANCH} {WAGO_BUILD} with hotfixes"
    f" (compared with {WAGO_ERA_BRANCH} {WAGO_ERA_BUILD} with hotfixes)"
)


def _int(value: str | None) -> int:
    try:
        return int(float(value or 0))
    except ValueError:
        return 0


def load_client(skill_line: int, branch: str, build: str) -> ClientRecipes:
    kw = {"branch": branch, "build": build}
    abilities: dict[int, tuple[int, int, bool]] = {}
    for r in wago_table("SkillLineAbility", **kw, hotfixes=True):
        if _int(r["SkillLine"]) == skill_line and _int(r["TrivialSkillLineRankHigh"]) > 0:
            on_learn = _int(r["AcquireMethod"]) == ACQUIRE_ON_SKILL_LEARN
            abilities.setdefault(
                _int(r["Spell"]),
                (_int(r["TrivialSkillLineRankLow"]), _int(r["TrivialSkillLineRankHigh"]), on_learn),
            )
    names = {_int(r["ID"]): r["Name_lang"].strip() for r in wago_table("SpellName", **kw, hotfixes=True) if _int(r["ID"]) in abilities}
    all_reagents = spell_reagents(wago_table("SpellReagents", **kw, hotfixes=True))
    reagents = {spell: pairs for spell, pairs in all_reagents.items() if spell in abilities}
    creates: dict[int, tuple[int, int]] = {}
    enchants: set[int] = set()
    for r in wago_table("SpellEffect", **kw, hotfixes=True):
        spell = _int(r["SpellID"])
        if spell not in abilities or _int(r["DifficultyID"]) != 0:
            continue
        if _int(r["Effect"]) == EFFECT_CREATE_ITEM and _int(r["EffectItemType"]):
            creates.setdefault(spell, (_int(r["EffectItemType"]), max(1, _int(r["EffectBasePointsF"]))))
        elif _int(r["Effect"]) == EFFECT_ENCHANT_ITEM:
            enchants.add(spell)
    return ClientRecipes(
        abilities=abilities, names=names, reagents=reagents, creates=creates, enchants=enchants,
        tools=_tools(set(abilities), kw),
    )


def load_spell_focus(spells: set[int]) -> dict[int, str]:
    """Recipe spell -> the object it is cast next to ("Forge", "Molten Foundry"), from the Forever client."""
    kw = {"branch": WAGO_BRANCH, "build": WAGO_BUILD}
    names = {_int(r["ID"]): r["Name_lang"].strip() for r in wago_table("SpellFocusObject", **kw, hotfixes=True)}
    out: dict[int, str] = {}
    for r in wago_table("SpellCastingRequirements", **kw, hotfixes=True):
        spell, focus = _int(r["SpellID"]), _int(r["RequiresSpellFocus"])
        if spell in spells and names.get(focus):
            out[spell] = names[focus]
    return out


def _tools(spells: set[int], kw: dict[str, str]) -> dict[int, tuple[int, str]]:
    """Recipe spell -> the tool it needs: a totem category ("Runed Copper Rod") and the item that is one."""
    category_item: dict[int, tuple[int, str]] = {}
    for r in sorted(wago_table("ItemSparse", **kw, hotfixes=True), key=lambda r: _int(r["ID"])):
        if _int(r.get("TotemCategoryID")):
            category_item.setdefault(_int(r["TotemCategoryID"]), (_int(r["ID"]), r["Display_lang"]))
    tools: dict[int, tuple[int, str]] = {}
    for r in wago_table("SpellTotems", **kw, hotfixes=True):
        spell = _int(r["SpellID"])
        if spell in spells and (tool := category_item.get(_int(r["RequiredTotemCategoryID_0"]))):
            tools[spell] = tool
    return tools


def with_child_skill_lines(skill_lines: set[int], rows: list[dict]) -> set[int]:
    """``skill_lines`` plus the Forever client's child lines of them (``SkillLine.ParentSkillLineID``).

    Forever's First Aid manuals ask for First Aid's child line 2942, not 129.
    """
    return skill_lines | {_int(r["ID"]) for r in rows if _int(r["ParentSkillLineID"]) in skill_lines}


def load_items(skill_lines: set[int]) -> Items:
    sparse = {_int(r["ID"]): r for r in wago_table("ItemSparse", hotfixes=True)}
    skill_lines = with_child_skill_lines(skill_lines, wago_table("SkillLine", hotfixes=True))
    learn_effects: dict[int, list[int]] = defaultdict(list)
    for r in wago_table("SpellEffect", hotfixes=True):
        if _int(r["Effect"]) == EFFECT_LEARN_SPELL and _int(r["DifficultyID"]) == 0:
            learn_effects[_int(r["SpellID"])].append(_int(r["EffectTriggerSpell"]))
    taught_by: dict[int, tuple[int, str, int]] = {}
    for item_id, spells in sorted(load_item_spells().items()):
        row = sparse.get(item_id)
        if row is None or _int(row["RequiredSkill"]) not in skill_lines:
            continue
        if not row["Display_lang"].startswith(TEACHING_PREFIXES):
            continue
        for spell in spells:
            for recipe in [spell, *learn_effects.get(spell, [])]:
                taught_by.setdefault(
                    recipe,
                    (item_id, row["Display_lang"], _int(row["RequiredSkillRank"]), _int(row["RequiredAbility"])),
                )
    return Items(
        names={i: r["Display_lang"] for i, r in sparse.items()},
        quality={i: _int(r["OverallQualityID"]) for i, r in sparse.items()},
        item_class={_int(r["ID"]): _int(r["ClassID"]) for r in wago_table("Item", hotfixes=True)},
        taught_by=taught_by,
        bind_on_pickup=frozenset(i for i, r in sparse.items() if _int(r["Bonding"]) == BIND_ON_PICKUP),
    )


def mark_bind_on_pickup(recipes: list[dict], bind_on_pickup: frozenset[int]) -> None:
    """Flags a recipe learned from an item that binds when picked up (``learn.bop``), so no page offers it on the Auction House."""
    for rec in recipes:
        if rec["learn"].get("itemId") in bind_on_pickup:
            rec["learn"]["bop"] = True


def made_by(items: set[int], sod_only: set[int]) -> dict[str, str]:
    """Reagent -> the profession that makes it, from the Forever client's recipes (Season of Discovery's left out)."""
    lines: dict[int, int] = {}
    for r in wago_table("SkillLineAbility", hotfixes=True):
        if _int(r["Spell"]) in sod_only:
            continue
        if _int(r["SkillLine"]) in CRAFTING_SKILL_LINES and _int(r["TrivialSkillLineRankHigh"]) > 0:
            lines.setdefault(_int(r["Spell"]), _int(r["SkillLine"]))
    out: dict[str, str] = {}
    for r in wago_table("SpellEffect", hotfixes=True):
        line = lines.get(_int(r["SpellID"]))
        item = _int(r["EffectItemType"])
        if line and _int(r["Effect"]) == EFFECT_CREATE_ITEM and item in items:
            out.setdefault(str(item), CRAFTING_SKILL_LINES[line])
    return dict(sorted(out.items(), key=lambda kv: int(kv[0])))


def maker_records(item_ids: set[int], recipes: list[dict]) -> dict[str, dict]:
    """Item -> what one craft of it takes, and the same for those reagents in turn.

    Prices an item nobody sells yet (a rod Blacksmithing makes) from its
    materials. Where several recipes make an item, the one learned first.
    """
    makers_of: dict[int, list[dict]] = defaultdict(list)
    for rec in recipes:
        if rec.get("creates"):
            makers_of[rec["creates"]["id"]].append(rec)
    out: dict[str, dict] = {}
    todo = sorted(item_ids)
    while todo:
        item = todo.pop()
        if str(item) in out or item not in makers_of:
            continue
        rec = min(makers_of[item], key=lambda r: (r["yellow"], r["spell"]))
        out[str(item)] = {"count": rec["creates"]["count"], "reagents": rec["reagents"]}
        todo.extend(r["id"] for r in rec["reagents"])
    return dict(sorted(out.items(), key=lambda kv: int(kv[0])))


UNCOMMON = 2
RARE = 3
ITEM_CLASS_WEAPON = 2
ITEM_CLASS_ARMOR = 4
ARMOR_SUBCLASS_SHIELD = 6
INVENTORY_HELD_IN_OFF_HAND = 23
DISENCHANT_COLUMNS = ["minLevel", "maxLevel", "chance", "mostlyFrom", "fromBlue"]
ITEM_QUALITY = {"uncommon": 2, "rare": 3, "epic": 4}
# Forever-added gear the addon gives a disenchant table: everything a Classic item of the same slot can be
# disenchanted from. Thrown weapons can't be (no Classic one has a DisenchantID).
NOT_DISENCHANTABLE_SLOTS = {"thrown"}


def _roll_chances(rows: list[dict]) -> dict[int, float]:
    """Item -> percent per disenchant from one loot table. Chance 0 in a group shares what the group's set chances leave."""
    chances: dict[int, float] = {}
    groups: dict[int, list[dict]] = defaultdict(list)
    for r in rows:
        groups[int(r["groupid"] or 0)].append(r)
    for group in groups.values():
        left = 100 - sum(float(r["ChanceOrQuestChance"] or 0) for r in group)
        shared = [r for r in group if not float(r["ChanceOrQuestChance"] or 0)]
        for r in group:
            chance = float(r["ChanceOrQuestChance"] or 0) or max(left, 0) / len(shared)
            item = int(r["item"] or 0)
            chances[item] = max(chances.get(item, 0), chance)
    return chances


def disenchanted_items() -> dict[int, list[object]]:
    """Items disenchanting gives (dusts, essences, shards) -> how a leveling enchanter gets them from green items.

    ``[minLevel, maxLevel, chance, mostlyFrom, fromBlue]``: the "Requires
    level" band of the green items that can give it, the best percent per
    disenchant, whether green weapons or armour give it most (None when
    neither is most), and whether blue items give it (shards). cmangos
    ``disenchant_loot_template`` joined to ``item_template.DisenchantID``.
    """
    tables = read_dump(cmangos_dump(), {"disenchant_loot_template", "item_template"})
    rows: dict[int, list[dict]] = defaultdict(list)
    for r in tables["disenchant_loot_template"]:
        if int(r["mincountOrRef"] or 0) >= 0:
            rows[int(r["entry"] or 0)].append(r)
    chances = {table: _roll_chances(rs) for table, rs in rows.items()}
    levels: dict[int, list[int]] = defaultdict(list)
    # item -> (item type, chance) for every green that can give it
    givers: dict[int, list[tuple[str, float]]] = defaultdict(list)
    from_blue: set[int] = set()
    for item in tables["item_template"]:
        table = int(item["DisenchantID"] or 0)
        if table and int(item["Quality"] or 0) == RARE:
            from_blue.update(chances.get(table, {}))
        required = int(item["RequiredLevel"] or 0)
        kind = _disenchant_kind(item)
        if not table or int(item["Quality"] or 0) != UNCOMMON or not required or not kind:
            continue
        for gives, chance in chances.get(table, {}).items():
            levels[gives].append(required)
            givers[gives].append((kind, chance))
    return {i: [min(lv), max(lv), *_best_giver(givers[i]), i in from_blue] for i, lv in levels.items()}


MOSTLY = 0.8


def _result_counts(row: dict) -> tuple[int, int]:
    """``(minCount, maxCount)`` for a disenchant loot row; both ≥ 1."""
    min_count = max(1, int(row["mincountOrRef"] or 1))
    max_count = max(min_count, int(row.get("maxcount") or min_count))
    return min_count, max_count


def build_addon_disenchant_tables() -> tuple[dict[int, tuple[int, int]], dict[int, dict[int, tuple[int, int, float]]]]:
    """Disenchant data for the MGA Prices addon's three-way verdict.

    Returns ``(items, tables)``:

    * ``items``: ``{item_id: (table_id, required_enchanting_skill)}`` for every
      item with a ``DisenchantID`` in ``item_template``.
    * ``tables``: ``{table_id: {result_item_id: (min_count, max_count, chance_pct)}}``
      where ``chance_pct`` is a percent to one decimal (Nexus Crystal drops 0.5% of the time).

    Reads ``disenchant_loot_template`` joined to ``item_template.DisenchantID`` and
    ``item_template.RequiredDisenchantSkill`` from the cmangos classic-db dump.
    """
    dump = read_dump(cmangos_dump(), {"disenchant_loot_template", "item_template"})

    # Build result rows per table, excluding group-reference rows (mincountOrRef < 0).
    raw_rows: dict[int, list[dict]] = defaultdict(list)
    for r in dump["disenchant_loot_template"]:
        if int(r["mincountOrRef"] or 0) >= 0:
            raw_rows[int(r["entry"] or 0)].append(r)

    # Compute per-table chance distributions, then build loot tables.
    result_tables: dict[int, dict[int, tuple[int, int, float]]] = {}
    for table_id, rows in raw_rows.items():
        chances = _roll_chances(rows)
        results: dict[int, tuple[int, int, float]] = {}
        for row in rows:
            result_id = int(row["item"] or 0)
            if result_id and result_id in chances:
                min_c, max_c = _result_counts(row)
                chance = round(chances[result_id], 1)
                results[result_id] = (min_c, max_c, int(chance) if chance.is_integer() else chance)
        if results:
            result_tables[table_id] = results

    # Build item → (table_id, required_skill) for every item with DisenchantID.
    items_map: dict[int, tuple[int, int]] = {}
    for item in dump["item_template"]:
        table_id = int(item["DisenchantID"] or 0)
        if not table_id or table_id not in result_tables:
            continue
        item_id = int(item["entry"] or 0)
        skill = int(item.get("RequiredDisenchantSkill") or 0)
        if item_id:
            items_map[item_id] = (table_id, skill)

    return items_map, result_tables


def disenchant_bands(item_template: list[dict]) -> dict[tuple[int, str], list[tuple[int, int]]]:
    """``(quality, kind) -> [(item level, table id)]`` from every Classic item with a DisenchantID, lowest level first.

    Classic picks an item's disenchant table by its quality, item level and whether it's armour or a weapon
    (``_disenchant_kind``): in cmangos that holds for every one of its disenchantable items, which the
    generator test checks.
    """
    tables: dict[tuple[int, str, int], Counter[int]] = defaultdict(Counter)
    for item in item_template:
        table_id = int(item["DisenchantID"] or 0)
        kind = _disenchant_kind(item)
        if table_id and kind:
            tables[(int(item["Quality"] or 0), kind, int(item["ItemLevel"] or 0))][table_id] += 1
    bands: dict[tuple[int, str], list[tuple[int, int]]] = defaultdict(list)
    for (quality, kind, level), counts in sorted(tables.items()):
        bands[(quality, kind)].append((level, counts.most_common(1)[0][0]))
    return dict(bands)


def band_table(bands: dict[tuple[int, str], list[tuple[int, int]]], quality: int, kind: str, level: int) -> int | None:
    """The table a Classic item of this quality, kind and item level disenchants from: the nearest Classic level
    at or below it (above the highest, the highest's). None below the lowest — Classic disenchants nothing there."""
    found = None
    for band_level, table_id in bands.get((quality, kind), []):
        if band_level > level:
            break
        found = table_id
    return found


def forever_disenchant_items(
    bands: dict[tuple[int, str], list[tuple[int, int]]],
    items: list[dict],
    classic_ids: set[int],
) -> dict[int, int]:
    """``item id -> table id`` for gear Forever added (items.json rows not in Classic's item_template), by Classic's rule.

    Forever's server doesn't publish disenchant tables, so this is Classic's rule applied to Forever's items:
    an estimate, which the addon marks as one.
    """
    out: dict[int, int] = {}
    for row in items:
        quality = ITEM_QUALITY.get(row["quality"])
        if row["id"] in classic_ids or quality is None or row["slot"] in NOT_DISENCHANTABLE_SLOTS:
            continue
        if row["weapon"] or row["slot"] == "held_in_off_hand" or row["itemType"] == "Shield":
            kind = "weapon"
        elif row["armor"] is not None or row["slot"] in {"finger", "neck", "back", "trinket"}:
            kind = "armor"
        else:
            continue
        table_id = band_table(bands, quality, kind, row["itemLevel"])
        if table_id:
            out[row["id"]] = table_id
    return out


def forever_disenchant_tables() -> dict[int, int]:
    """``forever_disenchant_items`` over the committed items.json and the cmangos dump."""
    item_template = read_dump(cmangos_dump(), {"item_template"})["item_template"]
    data = json.loads((WOW_DATA_DIR / "items" / "items.json").read_text(encoding="utf-8"))
    rows = [dict(zip(data["columns"], row)) for row in data["items"]]
    classic_ids = {int(item["entry"] or 0) for item in item_template}
    return forever_disenchant_items(disenchant_bands(item_template), rows, classic_ids)


def _disenchant_kind(item: dict) -> str | None:
    """"weapon" (weapons, shields and off-hands — they share the weapon tables) / "armor" (worn armour)."""
    cls = int(item["class"] or 0)
    if cls == ITEM_CLASS_WEAPON:
        return "weapon"
    if cls != ITEM_CLASS_ARMOR:
        return None
    if int(item["subclass"] or 0) == ARMOR_SUBCLASS_SHIELD or int(item["InventoryType"] or 0) == INVENTORY_HELD_IN_OFF_HAND:
        return "weapon"
    return "armor"


def _best_giver(givers: list[tuple[str, float]]) -> list[object]:
    """``[best percent, "weapon" / "armor" / None]`` — the type when most greens giving it at that chance are one type."""
    top = max(c for _, c in givers)
    kinds = [k for k, c in givers if c == top]
    common = max(set(kinds), key=kinds.count)
    return [round(top), common if kinds.count(common) >= MOSTLY * len(kinds) else None]


CLASSIC_README = """# Crafting guides — Classic server data

Trainers, vendors and loot are server-side, so the Forever client doesn't
ship them. This folder comes from
[cmangos classic-db](https://github.com/cmangos/classic-db) at commit
`{commit}`, licensed GPL-3.0 — see `LICENSE`. No cmangos code is used.

* `trainerSkills.json` — the skill a trainer asks before teaching a recipe
  (`npc_trainer` / `npc_trainer_template`), keyed by recipe spell id:
  `classic` as in cmangos, `forever` an estimate — moved by the same amount
  Forever moved the recipe's yellow skill, as Forever's own pattern items do.
* `sources.json` — where each pattern / formula item and each reagent comes
  from in Classic: vendors, quest rewards, mob drops, containers, and which
  items disenchanting gives, with the "Requires level" band of the green items
  that give each (`disenchant_loot_template` + `item_template`). A recipe's
  `price` is what its vendors ask (`item_template.BuyPrice`, copper, before
  any reputation discount).

Forever may differ; the page labels these as Classic. Generated by
`backend/scripts/wow_professions/build.py`. Never hand-edit.
"""


def profession_recipes(
    line: int, items: Items, classic: ClassicTeaching, trainer: dict[int, int], specs: dict[int, int] | None = None,
) -> tuple[list[dict], set[int]]:
    """A skill line's Forever recipes (``build_recipes``) and the Season of Discovery ones left out of them."""
    forever = load_client(line, WAGO_BRANCH, WAGO_BUILD)
    era = load_client(line, WAGO_ERA_BRANCH, WAGO_ERA_BUILD)
    taught = replace(classic, trainer=frozenset(trainer))
    return build_recipes(forever, era, items, taught, specs), sod_only_spells(forever, era, items, taught)


def main() -> None:
    items = load_items(set(PROFESSIONS.values()))
    zone_entries, zone_bounds = load_zones()
    classic_sources = ClassicSources(zone_bounds, WorldMapArt())
    classic = load_classic_teaching(classic_sources)
    trainer_skill = {line: load_trainer_skill(line) for line in [*PROFESSIONS.values(), MINING_SKILL_LINE]}
    recipes: dict[str, list[dict]] = {}
    quests_of: dict[str, list] = {}
    sod_only: set[int] = set()
    for key, line in PROFESSIONS.items():
        quests_of[key] = spec_quests(line)
        recipes[key], dropped = profession_recipes(line, items, classic, trainer_skill[line], trainer_specs(line, quests_of[key]))
        mark_bind_on_pickup(recipes[key], items.bind_on_pickup)
        sod_only |= dropped
    mining, dropped = profession_recipes(MINING_SKILL_LINE, items, classic, trainer_skill[MINING_SKILL_LINE])
    sod_only |= dropped
    mining_trainer = trainer_skill[MINING_SKILL_LINE]
    book, item_spells, enchant_points = load_book(), load_item_spells(), load_enchant_points()
    for key in DESCRIBES_FOR:
        add_effects(recipes[key], book, item_spells, enchant_points)
    for rows in recipes.values():
        mark_camp_objects(rows, book, item_spells)
    smelting = {key: smelting_for(recipes[key], mining, mining_trainer) if key in SMELTS_FOR else [] for key in PROFESSIONS}

    write_json(DATA_DIR / "mining.json", {
        "source": CLIENT_SOURCE,
        "skillLine": MINING_SKILL_LINE,
        **mining_records(mining, mining_trainer, load_spell_focus({rec["spell"] for rec in mining})),
    })

    reagent_ids = {r["id"] for rows in [*recipes.values(), *smelting.values()] for rec in rows for r in rec["reagents"]}
    crafted = made_by(reagent_ids, sod_only)
    every_recipe = [rec for rows in [*recipes.values(), mining] for rec in rows]
    for key, line in PROFESSIONS.items():
        used = {str(r["id"]) for rec in [*recipes[key], *smelting[key]] for r in rec["reagents"]}
        extra: dict[str, object] = {}
        if smelting[key]:
            extra["smelting"] = smelting[key]
        # The profession prices its own crafts and smelts from `recipes` / `smelting`; these are everyone else's.
        own = {rec["creates"]["id"] for rec in [*recipes[key], *smelting[key]] if rec.get("creates")}
        others = {int(k) for k, v in crafted.items() if k in used and v != CRAFTING_SKILL_LINES[line]} - own
        makers = maker_records(others, every_recipe)
        if makers:
            extra["makers"] = makers
        if quests_of[key]:
            extra["specs"] = spec_records(line, quests_of[key], items.names)
        write_json(DATA_DIR / f"{key}.json", {
            "source": CLIENT_SOURCE,
            "skillLine": line,
            "madeBy": {k: v for k, v in crafted.items() if k in used},
            "recipes": recipes[key],
            **extra,
        })

    trainer_skills: dict[str, dict[str, dict[str, int]]] = {}
    for key, line in PROFESSIONS.items():
        classic_skill = trainer_skill[line]
        trainer_skills[key] = {
            str(rec["spell"]): {"classic": classic_skill[rec["spell"]], "forever": forever_trainer_skill(classic_skill[rec["spell"]], rec)}
            for rec in recipes[key]
            if rec["learn"]["source"] == "trainer" and rec["spell"] in classic_skill
        }
    teaching = sorted({rec["learn"]["itemId"] for rows in recipes.values() for rec in rows if rec["learn"].get("itemId")})
    zone_names = {z.ui_map_id: z.name for z in zone_bounds}
    recipe_sources = {str(i): classic_sources.recipe_sources(i) for i in teaching}
    instances = add_instance_drops(recipe_sources, zone_bounds, zone_names, classic_sources.zone_names)
    reagent_sources = {str(i): classic_sources.reagent_sources(i) for i in sorted(reagent_ids)}
    everything = [*recipe_sources.values(), *reagent_sources.values()]
    spec_quest_ids = {q.quest for qs in quests_of.values() for q in qs}
    quests = quest_details({q for s in everything for q in s.get("quests", [])} | spec_quest_ids)
    for s in everything:
        if "quests" in s:
            s["quests"] = [q for q in s["quests"] if str(q) in quests]
            if not s["quests"]:
                del s["quests"]
    for q in quests.values():
        for giver in q[4]:
            classic_sources.zone_names[giver[3]] = zone_names[giver[3]]
    write_json(CLASSIC_DIR / "trainerSkills.json", {"source": f"cmangos/classic-db@{CMANGOS_COMMIT}", **trainer_skills})
    write_json(CLASSIC_DIR / "sources.json", {
        "source": f"cmangos/classic-db@{CMANGOS_COMMIT}",
        "vendorColumns": VENDOR_COLUMNS,
        "mobColumns": MOB_COLUMNS,
        "questColumns": ["id", "title", "level", "side", "givers"],
        "questGiverColumns": ["type", "entry", "name", "zone", "subzone", "x", "y", "faction"],
        "quests": quests,
        "instanceMobColumns": INSTANCE_COLUMNS,
        "instanceColumns": INSTANCE_INFO_COLUMNS,
        "instances": {str(k): v for k, v in sorted(instances.items())},
        "zones": {str(k): v for k, v in sorted(classic_sources.zone_names.items())},
        "territory": territory_of(classic_sources.zone_names, zone_entries),
        "recipes": {k: v for k, v in recipe_sources.items() if v},
        "reagents": {k: v for k, v in reagent_sources.items() if v},
        "disenchantColumns": DISENCHANT_COLUMNS,
        "disenchant": {str(i): lv for i, lv in sorted(disenchanted_items().items()) if i in reagent_ids},
    })
    de_items, de_tables = build_addon_disenchant_tables()
    write_json(CLASSIC_DIR / "disenchantTables.json", {
        "source": f"cmangos/classic-db@{CMANGOS_COMMIT}",
        "itemColumns": ["table", "skill"],
        "items": {str(item_id): list(entry) for item_id, entry in sorted(de_items.items())},
        "foreverNote": "Gear Forever added: the table Classic's rule (quality, item level, armour or weapon) gives it. An estimate.",
        "foreverItems": {str(item_id): table_id for item_id, table_id in sorted(forever_disenchant_tables().items())},
        "resultColumns": ["min", "max", "chance"],
        "tables": {
            str(table_id): {str(result_id): list(counts) for result_id, counts in sorted(results.items())}
            for table_id, results in sorted(de_tables.items())
        },
    })
    skin_mobs = classic_sources.skinnable_mobs()
    skin_zones = {int(str(r[4])) for r in skin_mobs}
    write_json(CLASSIC_DIR / "skinning.json", {
        "source": f"cmangos/classic-db@{CMANGOS_COMMIT}",
        "mobColumns": SKIN_MOB_COLUMNS,
        "mobs": skin_mobs,
        "leatherColumns": ["minLevel", "maxLevel", "leathers"],
        "leather": classic_sources.leather_by_level(),
        "leatherIds": classic_sources.leather_item_ids(),
        "zones": {str(z): zone_names[z] for z in sorted(skin_zones)},
        "territory": territory_of(skin_zones, zone_entries),
    })
    shutil.copyfile(CLASSIC_LICENSE, CLASSIC_DIR / "LICENSE")
    (CLASSIC_DIR / "README.md").write_text(CLASSIC_README.format(commit=CMANGOS_COMMIT), encoding="utf-8")
    print(", ".join(f"{k}: {len(v)} recipes" for k, v in recipes.items())
          + f"; {len(sod_only)} Season of Discovery recipes left out"
          + f"; {len(recipe_sources)} teaching items, {len(reagent_ids)} reagents -> {DATA_DIR}")


if __name__ == "__main__":
    main()

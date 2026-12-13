"""Gear only one side can get is marked so: reputation rewards, PvP rank gear and battleground vendors."""
import json

from scripts.wow_gear.faction_locks import CONDITION_REPUTATION_RANK_MIN, item_sides, rank_side, vendor_sides
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_reputation.faction_sides import faction_sides, lock_to_faction
from scripts.wow_reputation.rewards import ITEM_COLUMNS
from scripts.wow_world_map.factions import ALLIANCE_RACE_TEMPLATES, HORDE_RACE_TEMPLATES, FactionTemplate

SIDE_AT = ITEM_COLUMNS.index("side")


class _Api:
    def __init__(self, sides: dict[int, str]) -> None:
        self.sides = sides

    def find(self, path: str) -> dict | None:
        side = self.sides.get(int(path.rsplit("/", 1)[1]))
        return {"player_faction": {"type": side}} if side else None


def _masks(alliance: int = 0, horde: int = 0) -> dict[str, str]:
    """A ``Faction`` row whose races given in ``alliance`` / ``horde`` start Hated with it."""
    row = {f"ReputationBase_{i}": "0" for i in range(4)} | {f"ReputationRaceMasks{i}_0": "0" for i in range(4)}
    row |= {"ReputationBase_0": "-42000", "ReputationRaceMasks0_0": str(alliance or horde)}
    return row


def _reward(item_id: int, faction: int, side: str | None = None) -> list:
    values = {"id": item_id, "faction": faction, "side": side}
    return [values.get(column, 0) for column in ITEM_COLUMNS]


def test_blizzard_names_the_side_and_the_race_masks_fill_in():
    rows = {2798: _masks(horde=178), 2740: _masks(horde=690)}  # 690 = the Horde races hated
    sides = faction_sides(_Api({2798: "HORDE"}), rows, [2798, 2740])
    assert sides == {2798: "horde", 2740: "alliance"}


def test_a_reward_takes_its_factions_side_unless_the_item_names_one():
    locked = lock_to_faction([_reward(1, 2798), _reward(2, 609), _reward(3, 2798, "alliance")], {2798: "horde", 609: None})
    assert [row[SIDE_AT] for row in locked] == ["horde", None, "alliance"]


def test_a_rank_in_the_name_names_the_side():
    assert rank_side("Premier High Warlord's Blade") == "horde"
    assert rank_side("Knight-Captain's Silk Treads") == "alliance"
    assert rank_side("Champion's Plate Gauntlets") == "horde"
    assert rank_side("Sergeant's Cloak") is None  # both sides have sergeants


def test_item_sides_come_from_race_masks_rewards_and_pvp_ranks():
    def sparse(item_id: int, name: str, races: int = -1, rank: int = 0) -> dict[str, str]:
        return {"ID": str(item_id), "Display_lang": name, "AllowableRace_0": str(races), "RequiredPVPRank": str(rank)}

    rows = [
        sparse(1, "Orcish Blade", races=178),
        sparse(2, "Darkspear Voodoo Seal"),
        sparse(3, "Premier Marshal's Silk Vestments"),
        sparse(4, "General's Silk Boots", rank=16),
        sparse(5, "Marshal's Keepsake"),  # no rank asked, not Premier: just a name
    ]
    assert item_sides(rows, [_reward(2, 2798, "horde")], {1, 2, 3, 4, 5}) == {1: "horde", 2: "horde", 3: "alliance", 4: "horde"}


def _templates() -> dict[int, FactionTemplate]:
    def template(template_id: int, group: int = 0, enemy: int = 0) -> FactionTemplate:
        return FactionTemplate(template_id, 0, group, 0, enemy, (), ())

    players = [template(i, group=2) for i in ALLIANCE_RACE_TEMPLATES] + [template(i, group=4) for i in HORDE_RACE_TEMPLATES]
    return {t.id: t for t in [*players, template(1000, enemy=4), template(1001, enemy=2), template(1002)]}


def test_one_sides_vendor_or_reputation_locks_bind_on_pickup_gear():
    creatures = [{"Entry": str(e), "Faction": str(f), "VendorTemplateId": "0"} for e, f in ((1, 1000), (2, 1001), (3, 1002))]
    items = [{"entry": str(i), "bonding": "2" if i == 4 else "1"} for i in range(1, 7)]
    sales = [
        {"entry": str(vendor), "item": str(item), "condition_id": str(condition)}
        for vendor, item, condition in ((1, 1, 0), (2, 2, 0), (3, 3, 0), (1, 4, 0), (1, 5, 0), (3, 6, 7))
    ]
    conditions = {7: {"type": str(CONDITION_REPUTATION_RANK_MIN), "value1": "510"}}
    sides = vendor_sides(items, creatures, sales, [], _templates(), {1, 2, 3, 4, 5, 6}, {5}, conditions, {510: "H"})
    # 3: a neutral vendor. 4: bind on equip, so it can be traded. 5: also a drop. 6: asks Horde reputation.
    assert sides == {1: "A", 2: "H", 6: "H"}


def _data(path: str) -> dict:
    return json.loads((WOW_DATA_DIR / path).read_text(encoding="utf-8"))


def test_the_committed_rewards_carry_their_factions_side():
    by_faction = {
        faction: group["side"]
        for group in _data("character/reputationGroups.json")["groups"] if group["side"]
        for faction in group["factions"]
    }
    document = _data("reputation/reputationRewards.json")
    faction_at = document["columns"].index("faction")
    side_at = document["columns"].index("side")
    locked = [row for key in ("items", "classicItems") for row in document.get(key, []) if row[faction_at] in by_faction]
    assert locked
    assert [row for row in locked if row[side_at] != by_faction[row[faction_at]]] == []


def test_the_committed_gear_facts_lock_both_new_battle_factions():
    sides = _data("gear/gearFacts.json")["side"]
    assert {sides[i] for i in ("272059", "272061")} == {"horde"}
    assert {sides[i] for i in ("271903", "271905")} == {"alliance"}

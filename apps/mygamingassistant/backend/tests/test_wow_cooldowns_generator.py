"""The cooldown-crafts generator, and the committed file it writes."""
import json

from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_professions.cooldowns import item_crafts, long_cooldowns, recipe_crafts, with_shared_cooldowns

FILES = {
    "tailoring": {"recipes": [
        {"spell": 1, "name": "Slow Cloth", "learn": {"source": "item", "skill": 230},
         "reagents": [{"id": 10, "name": "Thread", "count": 2}], "creates": {"id": 11, "name": "Slow Cloth", "count": 1, "quality": 1}},
        {"spell": 2, "name": "Quick Bolt", "learn": {"source": "trainer"}, "reagents": [], "creates": {"id": 12, "name": "Bolt", "count": 1}},
        {"spell": 3, "name": "Slow Enchant", "learn": {"source": "trainer"}, "reagents": []},
    ]},
}


def test_only_cooldowns_of_an_hour_or_more_count() -> None:
    rows = [
        {"SpellID": "1", "RecoveryTime": "342000000", "CategoryRecoveryTime": "0"},
        {"SpellID": "2", "RecoveryTime": "1500", "CategoryRecoveryTime": "60000"},
        {"SpellID": "4", "RecoveryTime": "0", "CategoryRecoveryTime": "82800000"},
    ]
    assert long_cooldowns(rows) == {1: 342000000, 4: 82800000}


def test_recipe_crafts_need_a_cooldown_and_a_made_item() -> None:
    crafts = recipe_crafts(FILES, {1: 342000000, 3: 342000000})
    assert [c["spell"] for c in crafts] == [1]
    assert crafts[0]["profession"] == "tailoring"
    assert crafts[0]["skill"] == 230
    assert crafts[0]["creates"] == {"id": 11, "name": "Slow Cloth", "count": 1}


def test_item_crafts_read_the_item_cooldown_and_skip_recipe_items() -> None:
    items = {
        100: {"RequiredSkill": "165", "RequiredSkillRank": "250", "Display_lang": "Shaker"},
        101: {"RequiredSkill": "197", "RequiredSkillRank": "230", "Display_lang": "Pattern: Slow Cloth"},
        20: {"Display_lang": "Salt"},
        21: {"Display_lang": "Refined Salt"},
        11: {"Display_lang": "Slow Cloth"},
    }
    effects = {
        1: {"SpellID": "50", "CoolDownMSec": "255600000", "CategoryCoolDownMSec": "0"},
        2: {"SpellID": "1", "CoolDownMSec": "-1", "CategoryCoolDownMSec": "-1"},
    }
    links = [{"ItemEffectID": "1", "ItemID": "100"}, {"ItemEffectID": "2", "ItemID": "101"}]
    crafts = item_crafts(links, effects, items, {1: 342000000}, {50: 21, 1: 11}, {50: [(20, 1)]}, frozenset({1}))
    assert len(crafts) == 1
    assert crafts[0] == {
        "spell": 50, "profession": "leatherworking", "name": "Shaker", "skill": 250, "cooldownMs": 255600000,
        "item": {"id": 100, "name": "Shaker"}, "reagents": [{"id": 20, "name": "Salt", "count": 1}],
        "creates": {"id": 21, "name": "Refined Salt", "count": 1},
    }


def test_a_category_two_listed_crafts_are_on_is_a_shared_cooldown() -> None:
    crafts = [{"spell": 1}, {"spell": 2}, {"spell": 3}]
    shared = with_shared_cooldowns(crafts, {1: 310, 2: 310, 3: 9})
    assert [c["shared"] for c in shared] == [310, 310, None]


def test_committed_file_has_mooncloth_on_its_client_cooldown() -> None:
    crafts = json.loads((WOW_DATA_DIR / "advisor" / "cooldownCrafts.json").read_text(encoding="utf-8"))["crafts"]
    mooncloth = next(c for c in crafts if c["spell"] == 18560)
    assert mooncloth["cooldownMs"] == 342000000
    assert mooncloth["focus"] == "Moonwell"
    assert mooncloth["reagents"] == [{"id": 14256, "name": "Felcloth", "count": 2}]

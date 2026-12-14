"""Every generated JSON file that isn't checked, and why.

A file under the WoW data folder is either read by a source in ``claims.py`` or
listed here; ``tests/test_wow_verification_manifests.py`` fails on one that is
neither, so new data can't skip the check without saying so. Folders named
``classic`` hold cmangos (Classic) data, which is never shown as Forever's.
"""
from __future__ import annotations

_ITEMS_NOT_YET = "item facts, not checked yet: "
_NO_ITEMS = "no item facts: "

#: Path under the data folder (a trailing "/" covers the folder) -> why it isn't checked.
NOT_CHECKED: dict[str, str] = {
    "advisor/cooldownCrafts.json": _ITEMS_NOT_YET + "reagent and product names, taken from the professions/ recipe files",
    "advisor/professionRecipes.json": _NO_ITEMS + "recipe ids and names, read from the Game Data API",
    "advisor/questRewards.json": _NO_ITEMS + "quests and reward item ids, read from the Game Data API",
    "advisor/valuableSpells.json": _NO_ITEMS + "the mount spell id each class quest teaches, hand-kept",
    "professions/": _ITEMS_NOT_YET + "recipes, reagents, crates, writs and product names (/data/wow/recipe can check recipes)",
    "food/": _ITEMS_NOT_YET + "food names, levels, effects and recipe items",
    "library/": _ITEMS_NOT_YET + "book, card and reward names",
    "rares/": _ITEMS_NOT_YET + "drop names",
    "hunterPets/": _ITEMS_NOT_YET + "none confirmed; creature and ability data",
    "reputation/": _ITEMS_NOT_YET + "reward lists (the items themselves are in items.json and otherItems.json)",
    "changes/": _ITEMS_NOT_YET + "client-to-client item differences",
    "lootAddon/": _ITEMS_NOT_YET + "item effect estimates",
    "gear/": _ITEMS_NOT_YET + "where gear comes from",
    "items/itemIndex.json": _ITEMS_NOT_YET + "a search index of items.json",
    "items/itemCategories.json": _ITEMS_NOT_YET + "auction house categories",
    "legacy/": _ITEMS_NOT_YET + "rank reward item ids",
    "macros/": _ITEMS_NOT_YET + "item names for macros",
    "character/": _NO_ITEMS + "spell and reputation id maps",
    "classes/": _NO_ITEMS + "class details",
    "downrank/": _NO_ITEMS + "spell ranks",
    "dungeonQuestsAddon/": _NO_ITEMS + "journal art and set lists",
    "dungeons/dungeonFacts.json": _NO_ITEMS + "player caps",
    "dungeons/dungeonQuestsSeen.json": _NO_ITEMS + "quests",
    "dungeons/foreverDungeonQuests.json": _NO_ITEMS + "quests",
    "explore/": _NO_ITEMS + "zones",
    "guild/": _NO_ITEMS + "talent trees",
    "icons/": _NO_ITEMS + "icon ids",
    "preBis/foreverQuests.json": _NO_ITEMS + "quest reward ids, already read from the Game Data API (scripts.wow_prebis.build)",
    "quests/": _NO_ITEMS + "quests",
    "races/": _NO_ITEMS + "races",
    "spellbook/": _NO_ITEMS + "spells",
    "talents/": _NO_ITEMS + "talents (read from the Game Data API already)",
    "worldMap/": _NO_ITEMS + "maps",
    "dataRefresh.json": _NO_ITEMS + "build and date",
    "whatsNew.json": _NO_ITEMS + "site news",
}

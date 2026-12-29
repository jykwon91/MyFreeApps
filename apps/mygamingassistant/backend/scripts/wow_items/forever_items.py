"""The Forever client's ``Item`` and ``ItemSparse`` rows, hotfixes included.

The Forever client file holds only about 19,300 ItemSparse rows against
32,000 Item rows: most Classic gear (Hand of Justice, Blackhand's Breadth …)
isn't in it at all. It isn't encrypted away either — only ~90 rows sit in
TACT-keyed sections. The server sends those items as hotfix records, and the
client asks for each one the first time it meets the item.

So the rows are built in three layers, each newer than the one under it:

1. the client file, as wago.tools exports it;
2. the hotfix records wago.tools has collected (``useHotfixes=1``) — what the
   game itself puts over the file;
3. the operator's own Forever client cache (``DBCache.bin``), whose records
   are the server's latest answer to that client. It wins over wago.tools,
   which doesn't say how old its hotfixes are. A record the server removed is
   dropped.

Items no client has asked the server about yet are in none of these; they
stay out rather than being filled from another client's (re-itemized) data.
"""
from __future__ import annotations

import os
import shutil
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

from scripts.wow_client_paths import default_hotfix_cache
from scripts.wow_items.cache_freshness import (
    CacheState,
    committed_item_ids,
    describe,
    refuse_dropped_items,
    refuse_stale_cache,
)
from scripts.wow_items.dbd import decode_record, layout_for, parse_dbd
from scripts.wow_items.hotfix_cache import (
    HotfixCache,
    latest_records,
    newest_push_id,
    parse_hotfix_cache,
)
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_world_map.sources import (
    CACHE_DIR,
    WAGO_BRANCH,
    WAGO_BUILD,
    wago_table,
    wowdbdefs_definition,
)

# ItemSparse.Bonding: the item binds to whoever loots it.
BIND_ON_PICKUP = 1
# ItemSparse.Flags_0: the client marks the item deprecated.
ITEM_FLAG_DEPRECATED = 0x10

Row = dict[str, str]

# The committed item list, whose header says which cache it was built from (``cache_freshness``).
COMMITTED_ITEMS = WOW_DATA_DIR / "items" / "items.json"

HOTFIX_CACHE_ENV = "WOW_FOREVER_HOTFIX_CACHE"
DEFAULT_HOTFIX_CACHE = default_hotfix_cache()
# Table hash in each table's DB2 header (Item/ItemSparse checked on 1.60.1.70862; the spell
# tables are WoWDBDefs' manifest.json hashes, matched against the 70862 cache's entries).
TABLE_HASHES = {
    "Item": 0x50238EC2,
    "ItemSparse": 0x919BE54E,
    # An item whose icon is its appearance's (scripts/wow_icons): WoWDBDefs manifest.json hashes.
    "ItemModifiedAppearance": 0xE491AC55,
    "ItemAppearance": 0x42261B89,
    "Spell": 0xE111669E,
    "SpellName": 0x46C66698,
    "SpellEffect": 0xF04238A5,
    "SpellMisc": 0xC603EE28,
    "SpellAuraOptions": 0xF42FC065,
    "SpellDuration": 0xB423FA7A,
    "SpellRadius": 0xAB7E4841,
    "Talent": 0xF9A4265F,
    "TalentTab": 0x425D88C8,
    "SpellCastTimes": 0xFDBA5A66,
    "SpellLevels": 0x1DDEC5E6,
    "SpellPower": 0xA1ACE1DF,
    "SkillLineAbility": 0xFF4446F6,
    "SpellRange": 0xE051A69C,
    "SpellTargetRestrictions": 0xE064A75C,
    "SpellDescriptionVariables": 0x3CC89C00,
    "SpellXDescriptionVariables": 0xF3D99F2D,
    # Legacy (scripts/wow_legacy)
    "TraitSystem": 0x53E0E2E4,
    "TraitTree": 0x964B11D9,
    "TraitCurrency": 0x837C91E2,
    "TraitCost": 0x266BF08E,
    "TraitNode": 0xE1432D63,
    "TraitNodeEntry": 0x82E8D5D6,
    "TraitDefinition": 0xB292AC80,
    "TraitCond": 0x8D6A552D,
    "TraitEdge": 0x94D0AF81,
    "TraitNodeXTraitNodeEntry": 0xA4379E4E,
    "TraitCurrencySource": 0x94A4ED3B,
    "TraitTreeXTraitCurrency": 0x373BEE7B,
    "TraitNodeGroup": 0x601B98C1,
    "TraitNodeGroupXTraitNode": 0x1AA6B3DB,
    "TraitNodeGroupXTraitCond": 0xBDC77325,
    "RenownRewards": 0x65F2637D,
    "CurrencyTypes": 0x2F51378E,
    "Achievement": 0xD2EE2CA7,
    "Achievement_Category": 0x231B414D,
    # Item effects (scripts/wow_loot/item_effects)
    "ItemEffect": 0x4002A5B1,
    "ItemXItemEffect": 0x00CB674F,
    "SpellCooldowns": 0xF9F37C57,
    "SpellProcsPerMinute": 0xD0768C6C,
    "SpellShapeshift": 0xBC91EA17,
    "SpellEquippedItems": 0xE44ABBD4,
}
ITEM_TABLES = ("Item", "ItemSparse")


@dataclass(frozen=True)
class ForeverItemTables:
    item: dict[int, Row]
    sparse: list[Row]
    source: str


@dataclass(frozen=True)
class ForeverTables:
    """Client tables by name, each row by id with the hotfix layers applied."""

    rows: dict[str, dict[int, Row]]
    cache_build: int
    from_cache: int
    newest_push: int

    def table(self, name: str) -> list[Row]:
        return list(self.rows[name].values())

    def source(self) -> str:
        return (
            f"wago.tools DB2 {WAGO_BRANCH} {WAGO_BUILD} with hotfixes, plus the Forever client hotfix cache "
            f"{describe(CacheState(self.cache_build, self.from_cache, self.newest_push))}"
        )


def hotfix_cache_path(cli_value: str | None) -> Path:
    """The client cache to read: ``--hotfix-cache``, else the env var, else the operator's install."""
    path = Path(cli_value or os.environ.get(HOTFIX_CACHE_ENV) or DEFAULT_HOTFIX_CACHE)
    if not path.is_file():
        raise SystemExit(
            f"WoW Forever hotfix cache not found at {path}.\n"
            "Most Forever items exist only as server hotfixes, and this file is where the game keeps them,\n"
            "so the item list would come out short without it. Point at the client's\n"
            "_forever_/Cache/ADB/enUS/DBCache.bin with --hotfix-cache <path> or "
            f"{HOTFIX_CACHE_ENV}=<path>."
        )
    return path


def read_hotfix_cache(path: Path) -> HotfixCache:
    """Parse a copy of the cache, so the game's own file is only ever read."""
    copy = CACHE_DIR / "client-hotfixes" / "DBCache.bin"
    copy.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, copy)
    return parse_hotfix_cache(copy.read_bytes())


def merge_rows(base: Iterable[Row], overlay: Mapping[int, Row | None]) -> dict[int, Row]:
    """Rows by id with the overlay on top: a row replaces, None removes."""
    rows = {int(row["ID"]): row for row in base}
    for record_id, row in overlay.items():
        if row is None:
            rows.pop(record_id, None)
        else:
            rows[record_id] = row
    return dict(sorted(rows.items()))


def cache_overlay(cache: HotfixCache, table: str, definition: str) -> dict[int, Row | None]:
    """A table's records from the client cache, decoded with the layout the pinned build uses.

    The cache comes from whatever build the client is on. Its records only
    line up with the wago.tools columns when that build has the pinned
    build's layout, so anything else stops the run.
    """
    layouts = parse_dbd(definition)
    pinned = layout_for(layouts, WAGO_BUILD)
    client = layout_for(layouts, str(cache.build))
    if client is not pinned:
        raise SystemExit(
            f"{table}: the client cache is from build {cache.build}, whose layout differs from the pinned "
            f"{WAGO_BUILD}. Repin with `python -m scripts.wow_refresh apply`, or log into the game on the pinned build."
        )
    return {
        record_id: None if data is None else decode_record(pinned, record_id, data)
        for record_id, data in latest_records(cache.entries, TABLE_HASHES[table]).items()
    }


def removed_ids(cache: HotfixCache, table: str) -> set[int]:
    """The records of *table* the server removed, per the newest cache entry about each."""
    return {record_id for record_id, data in latest_records(cache.entries, TABLE_HASHES[table]).items() if data is None}


def cache_state(cache: HotfixCache) -> CacheState:
    """What the cache holds, as the committed item list's header records it: Item/ItemSparse records, newest push.

    Worked out without decoding a record, so a stale cache is caught before anything is written.
    """
    records = sum(len(latest_records(cache.entries, TABLE_HASHES[table])) for table in ITEM_TABLES)
    return CacheState(cache.build, records, newest_push_id(cache.entries))


def refuse_stale_hotfix_cache(cache_path: Path) -> None:
    """Stop the run now when the cache at *cache_path* is older than the committed item list's."""
    refuse_stale_cache(COMMITTED_ITEMS, cache_state(read_hotfix_cache(cache_path)))


def load_forever_tables(cache_path: Path, tables: Iterable[str]) -> ForeverTables:
    """``tables`` in three layers: the client file, wago.tools' hotfixes, then the client cache."""
    cache = read_hotfix_cache(cache_path)
    refuse_stale_cache(COMMITTED_ITEMS, cache_state(cache))
    merged: dict[str, dict[int, Row]] = {}
    from_cache = 0
    for table in tables:
        overlay = cache_overlay(cache, table, wowdbdefs_definition(table, cache.build))
        merged[table] = merge_rows(wago_table(table, hotfixes=True), overlay)
        from_cache += len(overlay)
        if table in ITEM_TABLES:  # build_items needs both an Item and an ItemSparse row
            refuse_dropped_items(committed_item_ids(COMMITTED_ITEMS), merged[table], removed_ids(cache, table), table)
    return ForeverTables(merged, cache.build, from_cache, newest_push_id(cache.entries))


def load_forever_item_tables(cache_path: Path) -> ForeverItemTables:
    forever = load_forever_tables(cache_path, ITEM_TABLES)
    plain = len(wago_table("ItemSparse"))
    source = forever.source()
    print(
        f"ItemSparse: {plain:,} rows in the client file, {len(forever.rows['ItemSparse']):,} with hotfixes "
        f"({forever.from_cache:,} Item/ItemSparse records from the client cache, build {forever.cache_build})"
    )
    return ForeverItemTables(forever.rows["Item"], forever.table("ItemSparse"), source)

"""Refresh the WoW Forever data from the newest client build.

Run from ``apps/mygamingassistant/backend``::

    python -m scripts.wow_refresh check             # is there a newer build?
    python -m scripts.wow_refresh check --record    # same, and record the newest build for the site
    python -m scripts.wow_refresh apply             # pin it, regenerate, report
    python -m scripts.wow_refresh apply --art       # also redraw the map art
    python -m scripts.wow_refresh report            # what changed against git HEAD

``check`` exits 0 when the data is current and 10 when a newer build exists.
Walk graphs are never rebuilt here: they need a few GB of client files, so run
``python -m scripts.wow_world_map.walk`` by hand when terrain or buildings
change. It ends by checking the item facts against Blizzard's item API
(``scripts.wow_verify.build``) and exits with that check's result. The talent
trees, reputations and Forever dungeon quests come from
Blizzard's Game Data API, so ``apply`` needs
``BLIZZARD_CLIENT_ID`` / ``BLIZZARD_CLIENT_SECRET`` in ``backend/.env``. See
``apps/mygamingassistant/docs/wow-forever-refresh.md``.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import urllib.request
from collections.abc import Collection
from datetime import UTC, date, datetime
from pathlib import Path

from scripts.wow_dungeons.quest_cache import QUEST_CACHE_ENV, quest_cache_path
from scripts.wow_items.forever_items import HOTFIX_CACHE_ENV, hotfix_cache_path
from scripts.wow_rares.creature_cache import CREATURE_CACHE_ENV, creature_cache_path
from scripts.wow_refresh.report import DATA_REFRESH_FILE, render_report
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_provenance.build import RECORD_NAME, prepare_record
from scripts.wow_provenance.table_check import TABLE_CHECK_NAME, compute_table_check, render_table_check
from scripts.wow_talents.blizzard_api import blizzard_credentials
from scripts.wow_world_map import sources

BACKEND_DIR = Path(__file__).resolve().parents[2]
APP_DIR = BACKEND_DIR.parent
SOURCES_FILE = BACKEND_DIR / "scripts" / "wow_world_map" / "sources.py"
BUILDS_URL = "https://wago.tools/api/builds"
EXIT_NEW_BUILD = 10
# Checks the generated item facts against Blizzard's item API.
VERIFY = ["scripts.wow_verify.build"]


def newest_release(builds: dict[str, list[dict[str, str]]], branch: str) -> tuple[str, date]:
    """The most recently published build of a branch and the day it was published. Fails
    loudly when the branch is gone, because a renamed branch would otherwise look like "no
    update" for ever."""
    published = builds.get(branch)
    if not published:
        raise SystemExit(f"wago.tools lists no builds for branch {branch!r}: has it been renamed?")
    newest = max(published, key=lambda b: b["created_at"])
    return newest["version"], date.fromisoformat(newest["created_at"][:10])


def newest_build(builds: dict[str, list[dict[str, str]]], branch: str) -> str:
    return newest_release(builds, branch)[0]


def repin(text: str, *, build: str, era_build: str) -> str:
    """``sources.py`` with its two client builds replaced."""
    for name, value in (("WAGO_BUILD", build), ("WAGO_ERA_BUILD", era_build)):
        text, count = re.subn(rf'^{name} = "[^"]+"$', f'{name} = "{value}"', text, flags=re.MULTILINE)
        if count != 1:
            raise SystemExit(f"could not find {name} in {SOURCES_FILE}")
    return text


def data_refresh_document(*, build: str, on: date, newest: tuple[str, date] | None = None) -> dict[str, str]:
    """What the hub's "Game data: patch … · updated …" line reads, so it is never hand-kept.

    ``newest`` is the newest build wago.tools lists and the day it appeared, so the site can say
    how far behind it is. A refresh that just pinned a build passes that build as ``newest``.
    """
    newest_build_, newest_on = newest or (build, on)
    return {
        "clientBuild": build,
        "refreshedOn": on.isoformat(),
        "newestKnownBuild": newest_build_,
        "newestKnownOn": newest_on.isoformat(),
    }


def write_provenance_files(refresh_document: dict[str, str], table_check: dict[str, object]) -> None:
    """Validate the three provenance files together, then write them, so a refusal leaves all three as committed.

    The provenance record reads the refresh record, the table check and every regenerated file, so it is built from the two
    in memory rather than from files nobody has written yet."""
    record_text = prepare_record(WOW_DATA_DIR, refresh=refresh_document, table_check=table_check)
    for path, text in (
        (APP_DIR / DATA_REFRESH_FILE, json.dumps(refresh_document, indent=2) + "\n"),
        (WOW_DATA_DIR / TABLE_CHECK_NAME, render_table_check(table_check)),
        (WOW_DATA_DIR / RECORD_NAME, record_text),
    ):
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")


def fetch_builds() -> dict[str, list[dict[str, str]]]:
    request = urllib.request.Request(BUILDS_URL, headers={"User-Agent": sources._USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def generators(*, art: bool, hotfix_cache: Path, quest_cache: Path, creature_cache: Path) -> list[list[str]]:
    world_map = ["scripts.wow_world_map.build", "--no-walk"]
    cache = ["--hotfix-cache", str(hotfix_cache)]
    if not art:
        world_map.append("--no-art")
    return [
        world_map,
        # Reads the World Map's committed services and zones: who trains each profession rank.
        ["scripts.wow_world_map.rank_trainers"],
        # Reads the World Map's zones.json and areas.json: the areas the Legacy "Explorer" challenge counts
        # (the MGA Explorer addon's Data.lua is regenerated from it by its vitest snapshot, -u).
        ["scripts.wow_explore.build"],
        # Reads the World Map's zones.json. Its images are published last, below.
        ["scripts.wow_satellite.build"],
        # The evidence the recipe data is checked against: Forever's SpellReagents with hotfixes, fetched now. It
        # replaces the cached download, so every reagent reader after it (Cooking, Professions, cooldowns) reads the same rows.
        ["scripts.wow_professions.recipe_reagents"],
        ["scripts.wow_food.build"],
        ["scripts.wow_professions.build"],
        # Blizzard recipe id -> recipe spell, for the character page (pinned client, like the build above).
        ["scripts.wow_professions.abilities"],
        # The crafts on a cooldown (Advisor page, professions addon): reads the Professions output above.
        ["scripts.wow_professions.cooldowns", *cache],
        # Which mobs drop each recipe material: reads the Food and Professions output above and the World Map's dungeons.
        ["scripts.wow_farm.build"],
        ["scripts.wow_gold.build"],
        ["scripts.wow_consumables.build"],
        ["scripts.wow_items.build", *cache],
        # Again: the Forever gear it gives a disenchant table is read from the items.json just built, so the first run
        # above (which the Cooking and farm steps need first) left ids the new item list no longer holds.
        ["scripts.wow_professions.build"],
        # The gear simulator's items (sim/); then `npm test -- -u` there rewrites its reports.
        ["scripts.wow_sim_items.build", *cache],
        # Armor kits and quest / vendor enchants: reads the sim's clientEnchants.json and the Professions output above.
        ["scripts.wow_enchant_appliers.build", *cache],
        # The Auction house's item categories, from the same client tables.
        ["scripts.wow_items.categories", *cache],
        # The live talent trees, from Blizzard's Game Data API (BLIZZARD_CLIENT_ID / _SECRET, checked in apply).
        ["scripts.wow_talents.build", *cache],
        # The reputation pane's headers, from the same Game Data API.
        ["scripts.wow_reputation.build"],
        # Reputation rewards: reads the World Map's quests and the Professions JSON above.
        ["scripts.wow_reputation.rewards_build", *cache],
        ["scripts.wow_reputation.reward_items_build", *cache],
        # The character page's dungeons: Boss Kills statistic ids checked against the client; reads the World Map.
        ["scripts.wow_character_dungeons.build"],
        # Reads the World Map, Item and quest-cache output above; reward items are in the icon build's wanted ids.
        # Its questSeen.json keeps quests a patch emptied from the cache; the Changes feed and Library read it.
        ["scripts.wow_quests.build", "--quest-cache", str(quest_cache)],
        # Reads the World Map, Professions and Item output above, and the Quests index just built (which quests have a page).
        ["scripts.wow_item_pages.build", *cache],
        # WoW Forever's own dungeons' quests, from the Game Data API; reads the World Map's foreverDungeons.json.
        ["scripts.wow_forever_quests.build"],
        # The Pre-raid BiS page: which of the item pages' quests Blizzard's Game Data API lists for Forever.
        ["scripts.wow_prebis.build"],
        ["scripts.wow_quest_rewards.build"],
        ["scripts.wow_profession_recipes.build"],
        # The Raid preparation page: the Onyxia attunement against Blizzard's API, and each raid's consumables.
        ["scripts.wow_raid_prep.build"],
        # The dungeon pages: Classic boss loot and quests, keeping only reward items the Item output above lists.
        ["scripts.wow_dungeons.build", "--quest-cache", str(quest_cache)],
        # Which side each quest giver and turn-in serves: reads the Quest and Dungeon output above.
        ["scripts.wow_npc_sides.build"],
        # Reads the Item, Talent and Quest output above (and the World Map's zones).
        ["scripts.wow_changes.build", *cache],
        # The item browser's index, beside the item pages: reads the Item output and the Changes feed above.
        ["scripts.wow_item_pages.index"],
        # Reads the Changes output above (a family Forever changed links to it).
        ["scripts.wow_downrank.build", *cache],
        # Reads the Changes and Downrank output above (changed marks, downrank links).
        ["scripts.wow_spellbook.build", *cache],
        # Reads the World Map and Item output above; its drop items are in the icon build's wanted ids.
        ["scripts.wow_rares.build", "--creature-cache", str(creature_cache)],
        # Reads the World Map's zones; its racial icons are in the icon build's wanted ids.
        ["scripts.wow_races.build", *cache],
        # Class icon file ids and resource types; its icons are in the icon build's wanted ids.
        ["scripts.wow_classes.build"],
        # Reads the World Map output above (spawn placement); its family and ability icons are in the icon build's wanted ids.
        ["scripts.wow_hunter_pets.build", *cache, "--creature-cache", str(creature_cache)],
        # Reads the Item output above; its books, cards and rewards are in the icon build's wanted ids.
        # Also reads the Quest pages' questSeen.json above (its reward quests).
        ["scripts.wow_library.build", *cache],
        # Its talent, challenge and reward icons are in the icon build's wanted ids.
        ["scripts.wow_legacy.build", *cache],
        # Reads the Professions, Item, Talent, Downrank, Spellbook, Rares, Races, Classes, Hunter pets, Library and Legacy output above. Its images are published last, below.
        ["scripts.wow_icons.build", *cache],
        # The AH's names: the client's ItemSparse plus the hotfix cache, like the Item build.
        ["scripts.wow_item_names.build", *cache],
        # The MGA Drops addon's Data.lua: cmangos creature loot with the Forever client's item names, like the Item build.
        ["scripts.wow_mob_drops.build", *cache],
        ["scripts.wow_macros.build"],
        # Reads the World Map, Professions and Item output above.
        ["scripts.wow_gear.build", *cache],
        # The Vendors page: reads the Item output above and the World Map's zones.
        ["scripts.wow_vendors.build", *cache],
        # The new build's icons must be in R2 before the data naming them ships (needs scripts/.env.r2).
        ["scripts.wow_icons.publish", "--to", "r2"],
        # Same for the World Map's satellite pictures (satellite.json names the build).
        ["scripts.wow_satellite.publish", "--to", "r2"],
    ]


def record_newest(path: Path, newest: tuple[str, date]) -> dict[str, str]:
    """The refresh record with the newest build wago.tools lists, keeping what the data was built from."""
    current = json.loads(path.read_text(encoding="utf-8"))
    return data_refresh_document(build=current["clientBuild"], on=date.fromisoformat(current["refreshedOn"]), newest=newest)


def check(*, record: bool, accept_changed_tables: Collection[str] = ()) -> int:
    latest, published_on = newest_release(fetch_builds(), sources.WAGO_BRANCH)
    print(f"pinned {sources.WAGO_BUILD}, newest on {sources.WAGO_BRANCH}: {latest} ({published_on})")
    if record:
        # Everything is worked out and validated before the first file is written, so a stop (wago.tools unreachable, a
        # table gone, a dataset dropped) leaves dataRefresh.json, foreverTableCheck.json and datasetProvenance.json as committed.
        table_check = compute_table_check(latest, sources.WAGO_BRANCH, datetime.now(UTC).date(), accept_changed_tables=accept_changed_tables)
        write_provenance_files(record_newest(APP_DIR / DATA_REFRESH_FILE, (latest, published_on)), table_check)
    return 0 if latest == sources.WAGO_BUILD else EXIT_NEW_BUILD


def apply(
    *, art: bool, hotfix_cache: str | None, quest_cache: str | None, creature_cache: str | None, accept_changed_tables: Collection[str] = (),
) -> int:
    # Checked before anything is repinned, so a missing cache or Blizzard credential stops the run cleanly.
    blizzard_credentials()
    cache_path = hotfix_cache_path(hotfix_cache)
    quest_path = quest_cache_path(quest_cache)
    creature_path = creature_cache_path(creature_cache)
    builds = fetch_builds()
    latest, latest_on = newest_release(builds, sources.WAGO_BRANCH)
    era = newest_build(builds, sources.WAGO_ERA_BRANCH)
    # Asked before anything is repinned or regenerated: it is the step that goes over the network and may stop the run, and
    # a stop here leaves the worktree as it was.
    today = datetime.now(UTC).date()
    table_check = compute_table_check(latest, sources.WAGO_BRANCH, today, accept_changed_tables=accept_changed_tables)
    SOURCES_FILE.write_text(
        repin(SOURCES_FILE.read_text(encoding="utf-8"), build=latest, era_build=era),
        encoding="utf-8",
    )
    print(f"pinned Forever {latest}, Classic Era {era}", flush=True)
    # The hotfixed exports grow within a build: every generator of this run reads the same, current set.
    for build in (latest, era):
        sources.clear_hotfix_downloads(build)
    for module in generators(art=art, hotfix_cache=cache_path, quest_cache=quest_path, creature_cache=creature_path):
        print(f"running {' '.join(module)}", flush=True)
        # Each generator imports the pins at start-up, so each needs its own process.
        subprocess.run([sys.executable, "-m", *module], cwd=BACKEND_DIR, check=True)
    # Only after every generator succeeded, so the hub never claims a refresh that stopped halfway. The three provenance files
    # are validated together first: a refusal here leaves them as committed (the generators' own output stays for review).
    write_provenance_files(data_refresh_document(build=latest, on=today, newest=(latest, latest_on)), table_check)
    print(render_report(APP_DIR))
    # Last, so a difference to look at leaves a finished refresh behind it. CI fails until it passes.
    return subprocess.run([sys.executable, "-m", *VERIFY], cwd=BACKEND_DIR, check=False).returncode


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh the WoW Forever data.")
    commands = parser.add_subparsers(dest="command", required=True)
    check_parser = commands.add_parser("check")
    accept_help = (
        "a table wago.tools no longer serves for the committed build, which really did change; repeatable. "
        "For a person only: refused when MGA_UNATTENDED is set (the daily run)"
    )
    check_parser.add_argument("--accept-changed-tables", action="append", default=[], metavar="TABLE", help=accept_help)
    check_parser.add_argument(
        "--record", action="store_true", help="write the newest build into dataRefresh.json, so the site can show how far behind it is"
    )
    commands.add_parser("report")
    apply_parser = commands.add_parser("apply")
    apply_parser.add_argument("--art", action="store_true", help="also redraw the map art")
    apply_parser.add_argument("--accept-changed-tables", action="append", default=[], metavar="TABLE", help=accept_help)
    apply_parser.add_argument(
        "--hotfix-cache",
        help=f"the Forever client's Cache/ADB/enUS/DBCache.bin (default: ${HOTFIX_CACHE_ENV}, else the install path)",
    )
    apply_parser.add_argument(
        "--quest-cache",
        help=f"the Forever client's Cache/WDB/enUS/questcache.wdb (default: ${QUEST_CACHE_ENV}, else the install path)",
    )
    apply_parser.add_argument(
        "--creature-cache",
        help=f"the Forever client's Cache/WDB/enUS/creaturecache.wdb (default: ${CREATURE_CACHE_ENV}, else the install path)",
    )
    args = parser.parse_args()
    if args.command == "check":
        return check(record=args.record, accept_changed_tables=args.accept_changed_tables)
    if args.command == "report":
        print(render_report(APP_DIR))
        return 0
    return apply(
        art=args.art, hotfix_cache=args.hotfix_cache, quest_cache=args.quest_cache, creature_cache=args.creature_cache,
        accept_changed_tables=args.accept_changed_tables,
    )


if __name__ == "__main__":
    raise SystemExit(main())

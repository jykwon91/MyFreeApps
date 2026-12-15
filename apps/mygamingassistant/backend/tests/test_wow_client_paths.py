"""The refresh finds the game's caches with no flags or env vars on both the Windows PC and the Mac."""
from __future__ import annotations

from pathlib import Path

import pytest

from scripts.wow_client_paths import (
    default_creature_cache,
    default_hotfix_cache,
    default_quest_cache,
    default_wtf,
    forever_root,
)
from scripts.wow_dungeons.quest_cache import DEFAULT_QUEST_CACHE
from scripts.wow_items.forever_items import DEFAULT_HOTFIX_CACHE
from scripts.wow_rares.creature_cache import DEFAULT_CREATURE_CACHE
from scripts.wow_writs.build import DEFAULT_WTF


def test_windows_defaults_are_the_d_drive_install() -> None:
    assert forever_root("win32") == Path("D:/World of Warcraft/_forever_")
    assert default_hotfix_cache("win32") == Path("D:/World of Warcraft/_forever_/Cache/ADB/enUS/DBCache.bin")
    assert default_quest_cache("win32") == Path("D:/World of Warcraft/_forever_/Cache/WDB/enUS/questcache.wdb")
    assert default_creature_cache("win32") == Path("D:/World of Warcraft/_forever_/Cache/WDB/enUS/creaturecache.wdb")
    assert default_wtf("win32") == Path("D:/World of Warcraft/_forever_/WTF")


@pytest.mark.parametrize("platform", ["darwin", "linux"])
def test_other_platforms_use_the_mac_applications_install(platform: str) -> None:
    assert forever_root(platform) == Path("/Applications/World of Warcraft/_forever_")
    assert default_hotfix_cache(platform) == Path("/Applications/World of Warcraft/_forever_/Cache/ADB/enUS/DBCache.bin")
    assert default_quest_cache(platform) == Path("/Applications/World of Warcraft/_forever_/Cache/WDB/enUS/questcache.wdb")
    assert default_creature_cache(platform) == Path("/Applications/World of Warcraft/_forever_/Cache/WDB/enUS/creaturecache.wdb")
    assert default_wtf(platform) == Path("/Applications/World of Warcraft/_forever_/WTF")


def test_the_cache_modules_default_to_this_machines_paths() -> None:
    assert DEFAULT_HOTFIX_CACHE == default_hotfix_cache()
    assert DEFAULT_QUEST_CACHE == default_quest_cache()
    assert DEFAULT_CREATURE_CACHE == default_creature_cache()
    assert DEFAULT_WTF == default_wtf()

"""Where the WoW Forever client keeps its files on this machine: the Windows PC's D: drive or the Mac's /Applications."""
from __future__ import annotations

import sys
from pathlib import Path

WINDOWS_FOREVER_ROOT = Path("D:/World of Warcraft/_forever_")
MAC_FOREVER_ROOT = Path("/Applications/World of Warcraft/_forever_")


def forever_root(platform: str | None = None) -> Path:
    """The client's ``_forever_`` folder for ``platform`` (default: this machine)."""
    return WINDOWS_FOREVER_ROOT if (platform or sys.platform) == "win32" else MAC_FOREVER_ROOT


def default_hotfix_cache(platform: str | None = None) -> Path:
    return forever_root(platform) / "Cache" / "ADB" / "enUS" / "DBCache.bin"


def default_quest_cache(platform: str | None = None) -> Path:
    return forever_root(platform) / "Cache" / "WDB" / "enUS" / "questcache.wdb"


def default_creature_cache(platform: str | None = None) -> Path:
    return forever_root(platform) / "Cache" / "WDB" / "enUS" / "creaturecache.wdb"


def default_wtf(platform: str | None = None) -> Path:
    return forever_root(platform) / "WTF"

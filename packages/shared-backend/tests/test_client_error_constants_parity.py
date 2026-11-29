"""The phone's and the website's error reporters cut reports to the limits ``POST /errors`` enforces.

``packages/shared-core/src/constants/clientErrors.ts`` repeats them; a cap that
drifted would have the server refuse every report over it.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from platform_shared.core import client_error_constants as server

_PACKAGES = Path(__file__).resolve().parents[2]
_TS = _PACKAGES / "shared-core" / "src" / "constants" / "clientErrors.ts"
_MOBILE_TS = _PACKAGES / "shared-mobile" / "src" / "constants" / "errorReporting.ts"


def _ts() -> str:
    return _TS.read_text(encoding="utf-8")


def _ts_number(name: str) -> int:
    match = re.search(rf"export const {name} = ([0-9_]+);", _ts())
    assert match, f"{name} not found in {_TS}"
    return int(match.group(1).replace("_", ""))


def _ts_strings(name: str) -> tuple[str, ...]:
    match = re.search(rf"export const {name} = \[([^\]]*)\] as const;", _ts())
    assert match, f"{name} not found in {_TS}"
    return tuple(re.findall(r'"([^"]+)"', match.group(1)))


def _ts_regex(name: str) -> str:
    match = re.search(rf"export const {name} = /(.+)/;", _ts())
    assert match, f"{name} not found in {_TS}"
    return _unescaped(match.group(1))


def _unescaped(pattern: str) -> str:
    """A JavaScript literal escapes its slashes, and Pydantic's engine a "[" in a class; neither changes what matches."""
    return pattern.replace("\\/", "/").replace("\\[", "[")


@pytest.mark.parametrize(
    "name",
    [
        "CLIENT_ERROR_MESSAGE_MAX_LENGTH",
        "CLIENT_ERROR_STACK_MAX_LENGTH",
        "CLIENT_ERROR_SCREEN_MAX_LENGTH",
        "CLIENT_ERROR_APP_VERSION_MAX_LENGTH",
        "CLIENT_ERROR_CODE_MAX_LENGTH",
        "CLIENT_ERROR_TAG_VALUE_MAX_LENGTH",
    ],
)
def test_caps_match(name: str) -> None:
    assert _ts_number(name) == getattr(server, name)


@pytest.mark.parametrize(
    "name", ["CLIENT_ERROR_CODE_PATTERN", "CLIENT_ERROR_APP_VERSION_PATTERN", "CLIENT_ERROR_SCREEN_PATTERN"],
)
def test_patterns_match(name: str) -> None:
    assert _ts_regex(name) == _unescaped(getattr(server, name))


def test_tag_keys_match() -> None:
    assert set(_ts_strings("CLIENT_ERROR_TAG_KEYS")) == server.CLIENT_ERROR_TAG_KEYS


@pytest.mark.parametrize("name", ["CLIENT_ERROR_PLATFORMS", "CLIENT_ERROR_KINDS"])
def test_enums_match(name: str) -> None:
    assert _ts_strings(name) == getattr(server, name)


def test_kept_reports_are_dropped_before_the_server_would_delete_them() -> None:
    """A fatal report kept on the phone past retention would be pruned on the next write anyway."""
    mobile = _MOBILE_TS.read_text(encoding="utf-8")
    match = re.search(r"export const PENDING_ERROR_REPORT_MAX_AGE_MS = (\d+) \* 24 \* 60 \* 60 \* 1000;", mobile)
    assert match
    assert int(match.group(1)) <= server.CLIENT_ERROR_RETENTION_DAYS


def test_the_mobile_constants_dont_repeat_the_shared_ones() -> None:
    """One copy of the server's shape, in @platform/core, for both reporters."""
    assert "CLIENT_ERROR_" not in _MOBILE_TS.read_text(encoding="utf-8")

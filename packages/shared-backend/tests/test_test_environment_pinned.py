"""Every vitest and jest config loads the shared pin of the test locale and time zone.

A config without it runs its tests in whatever locale and zone the machine has, so a German or
Auckland laptop fails tests CI passes ("Nov 1, 2026" reads "1. Nov. 2026"), and the failure looks
like a broken test rather than a missing setup. The pin is
packages/shared-core/test-support/pinTestEnvironment.cjs.
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_PIN = "packages/shared-core/test-support/pinTestEnvironment.cjs"
_COMMENT = re.compile(r"/\*.*?\*/|//[^\n]*", re.DOTALL)


def _test_configs() -> list[Path]:
    tracked = subprocess.run(
        ["git", "ls-files", "*vitest.config.ts", "*jest.config.js"],
        cwd=_REPO_ROOT,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.split()
    return [_REPO_ROOT / path for path in tracked]


def test_configs_are_found() -> None:
    assert len(_test_configs()) > 20, "The search found too few test configs, so the check below would pass on nothing."


@pytest.mark.parametrize("config", _test_configs(), ids=lambda path: str(path.relative_to(_REPO_ROOT)))
def test_config_loads_the_test_environment_pin(config: Path) -> None:
    source = _COMMENT.sub("", config.read_text(encoding="utf-8"))
    loads = re.findall(r"""(?:import|require\()\s*["']([^"']*pinTestEnvironment\.cjs)["']""", source)
    assert len(loads) == 1, f"{config.relative_to(_REPO_ROOT)} must load {_PIN} exactly once."
    # A template is rendered into apps/<slug>/<its own folder>, and its path is written for there.
    home = _REPO_ROOT / "apps" / "slug" / config.parent.name if "infra" in config.relative_to(_REPO_ROOT).parts[:1] else config.parent
    assert (home / loads[0]).resolve() == _REPO_ROOT / _PIN


def test_pin_sets_locale_and_zone() -> None:
    source = (_REPO_ROOT / _PIN).read_text(encoding="utf-8")
    for variable in ("LC_ALL", "LANG", "LANGUAGE", "TZ"):
        assert f"process.env.{variable} =" in source

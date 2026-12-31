"""Conformance: an app that imports the shared image cleaner declares Pillow itself.

``platform_shared.core.image_cleaning`` imports ``PIL`` and ``pillow_heif``, but shared-backend lists them
only as dev extras (the same rule as twilio and anthropic), so an app that reaches the module without its own
runtime dependencies imports fine on a developer machine and fails when the image is built.
"""
from __future__ import annotations

import re
import tomllib
from pathlib import Path

import pytest

from tests.conformance_support import _REPO_ROOT

_IMPORT = re.compile(
    r"^\s*(?:from\s+platform_shared\.core(?:\.image_cleaning\b|\s+import\s+[^\n]*\bimage_cleaning\b)"
    r"|import\s+platform_shared\.core\.image_cleaning\b)",
    re.MULTILINE,
)
_REQUIRED = ("pillow", "pillow-heif")
_NAME = re.compile(r"^\s*([A-Za-z0-9][A-Za-z0-9._-]*)")


def _backends() -> list[Path]:
    return sorted((_REPO_ROOT / "apps").glob("*/backend")) + [_REPO_ROOT / "infra" / "templates" / "scaffold" / "backend"]


def _imports_image_cleaning(backend: Path) -> bool:
    return any(_IMPORT.search(path.read_text(encoding="utf-8")) for path in (backend / "app").rglob("*.py"))


def _runtime_dependencies(backend: Path) -> set[str]:
    pyproject = backend / "pyproject.toml"
    if not pyproject.is_file():
        return set()
    names = set()
    for line in tomllib.loads(pyproject.read_text(encoding="utf-8"))["project"]["dependencies"]:
        match = _NAME.match(line)
        if match:
            names.add(re.sub(r"[-_.]+", "-", match.group(1)).lower())
    return names


def test_the_check_sees_the_apps_that_import_the_cleaner() -> None:
    importers = [b.parent.name for b in _backends() if _imports_image_cleaning(b)]
    assert "mybookkeeper" in importers


@pytest.mark.parametrize("backend", _backends(), ids=lambda path: path.parent.name if path.parent.name != "templates" else "scaffold")
def test_an_app_importing_the_image_cleaner_declares_pillow_and_pillow_heif(backend: Path) -> None:
    if not _imports_image_cleaning(backend):
        pytest.skip("does not import platform_shared.core.image_cleaning")
    missing = [name for name in _REQUIRED if name not in _runtime_dependencies(backend)]
    assert not missing, (
        f"{backend.relative_to(_REPO_ROOT)} imports platform_shared.core.image_cleaning but its "
        f"pyproject.toml [project].dependencies lacks {missing}; pin them there (and uv lock)."
    )

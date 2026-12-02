"""pytest-asyncio is the only plugin that runs async tests here, and an anyio mark is a collection error.

anyio's pytest plugin ships inside anyio, which the app needs, so it is always installed. If it is on, it
wraps the async fixtures of any test marked ``@pytest.mark.anyio``, and depending on which of it and
pytest-asyncio registers last (the order follows the runner's filesystem) a fixture and its test land on
different event loops: an asyncpg connection opened by the fixture then fails with "attached to a
different loop". ``pytest.ini`` turns the plugin off and ``--strict-markers`` rejects the mark, so the
mark cannot come back as a silent no-op.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from typing import Final

PYTEST_INI: Final = Path(__file__).resolve().parent.parent / "pytest.ini"

ANYIO_MARKED_TEST: Final = """
import pytest


@pytest.mark.anyio
async def test_it():
    pass
"""


def _run_pytest(tmp_path: Path, *config_args: str) -> subprocess.CompletedProcess[str]:
    (tmp_path / "test_marked.py").write_text(ANYIO_MARKED_TEST)
    return subprocess.run(
        [
            sys.executable, "-m", "pytest", "-c", str(PYTEST_INI), "--rootdir", str(tmp_path),
            "-p", "no:cacheprovider", *config_args, str(tmp_path / "test_marked.py"),
        ],
        capture_output=True, text=True, cwd=tmp_path, check=False,
    )


def test_an_anyio_mark_is_a_collection_error(tmp_path: Path) -> None:
    result = _run_pytest(tmp_path)

    assert result.returncode != 0, result.stdout + result.stderr
    assert "'anyio' not found in `markers` configuration option" in result.stdout + result.stderr


def test_the_same_test_passes_when_the_anyio_plugin_is_on(tmp_path: Path) -> None:
    """The control: without the app's addopts the mark is accepted, so the test above fails only because of them."""
    result = _run_pytest(tmp_path, "-o", "addopts=")

    assert result.returncode == 0, result.stdout + result.stderr
    assert "1 passed" in result.stdout, result.stdout + result.stderr

"""One plugin runs the async tests, so a fixture and its test always share an event loop.

pytest-asyncio (``asyncio_mode = auto``) runs every async test. anyio's pytest plugin also wraps the
async fixtures of any test marked ``@pytest.mark.anyio``, and the two both hook ``pytest_fixture_setup``.
Whichever registers last wraps the other, and plugin registration follows the order the runner's
filesystem lists site-packages in. On some CI runners anyio won: the fixtures of the marked tests ran on
anyio's loop, the tests on pytest-asyncio's, and every asyncpg connection a fixture opened failed with
"attached to a different loop". SQLite-backed tests never noticed, since aiosqlite binds no loop.

The package config turns the anyio plugin off and ``--strict-markers`` makes a ``@pytest.mark.anyio`` mark a
collection error. These tests run a small suite in a subprocess, with ``-p asyncio`` registering
pytest-asyncio first: the order that exposed the flake.
"""
from __future__ import annotations

import subprocess
import sys
import textwrap
from pathlib import Path
from typing import Final

PACKAGE_CONFIG: Final = Path(__file__).resolve().parent.parent / "pyproject.toml"

# The pattern the flake hit: an async fixture that holds a loop-bound resource, and a test that uses it.
ANYIO_MARKED_SUITE: Final = textwrap.dedent(
    '''
    import asyncio

    import pytest
    import pytest_asyncio


    @pytest_asyncio.fixture()
    async def loop_of_fixture():
        yield asyncio.get_running_loop()


    @pytest.mark.anyio
    async def test_the_fixture_ran_on_the_tests_loop(loop_of_fixture):
        assert asyncio.get_running_loop() is loop_of_fixture
    '''
)


def _run_pytest(tmp_path: Path, suite: str, *config_args: str) -> subprocess.CompletedProcess[str]:
    (tmp_path / "test_suite.py").write_text(suite)
    return subprocess.run(
        [
            sys.executable, "-m", "pytest", "-c", str(PACKAGE_CONFIG), "--rootdir", str(tmp_path),
            "-p", "no:cacheprovider", "-p", "asyncio", *config_args, str(tmp_path / "test_suite.py"),
        ],
        capture_output=True, text=True, cwd=tmp_path, check=False,
    )


def test_a_fixture_and_its_test_share_a_loop_when_pytest_asyncio_registers_first(tmp_path: Path) -> None:
    """The marked suite under the package's config. Registering the mark lets --strict-markers collect it."""
    result = _run_pytest(tmp_path, ANYIO_MARKED_SUITE, "-o", "markers=anyio: probe")

    assert result.returncode == 0, result.stdout + result.stderr
    assert "1 passed" in result.stdout, result.stdout + result.stderr


def test_the_same_suite_splits_its_loops_when_the_anyio_plugin_is_on(tmp_path: Path) -> None:
    """The control: the same suite with the package's addopts removed. If it stops failing, the run above proves nothing."""
    result = _run_pytest(tmp_path, ANYIO_MARKED_SUITE, "-o", "addopts=")

    assert result.returncode == 1, result.stdout + result.stderr
    assert "1 failed" in result.stdout, result.stdout + result.stderr
    assert "test_the_fixture_ran_on_the_tests_loop" in result.stdout, result.stdout + result.stderr


def test_an_anyio_mark_is_a_collection_error(tmp_path: Path) -> None:
    result = _run_pytest(tmp_path, ANYIO_MARKED_SUITE)

    assert result.returncode == 2, result.stdout + result.stderr
    assert "'anyio' not found in `markers` configuration option" in result.stdout + result.stderr

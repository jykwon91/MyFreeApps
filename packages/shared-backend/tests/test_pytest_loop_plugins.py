"""One plugin runs the async tests, so a fixture and its test always share an event loop.

pytest-asyncio (``asyncio_mode = auto``) runs every async test. anyio's pytest plugin also wraps the
async fixtures of any test marked ``@pytest.mark.anyio``, and the two both hook ``pytest_fixture_setup``.
Whichever registers last wraps the other, and plugin registration follows the order the runner's
filesystem lists site-packages in. On some CI runners anyio won: the fixtures of the marked tests ran on
anyio's loop, the tests on pytest-asyncio's, and every asyncpg connection a fixture opened failed with
"attached to a different loop". SQLite-backed tests never noticed, since aiosqlite binds no loop.
"""
from __future__ import annotations

import ast
import subprocess
import sys
import textwrap
from pathlib import Path
from typing import Final

TESTS_DIR: Final = Path(__file__).resolve().parent
PACKAGE_CONFIG: Final = TESTS_DIR.parent / "pyproject.toml"

# The marked-test pattern the flake hit: an async fixture that holds a loop-bound resource, a test using it.
MARKED_TEST_WITH_ASYNC_FIXTURE: Final = textwrap.dedent(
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


def _uses_anyio_marker(tree: ast.AST) -> bool:
    return any(
        isinstance(node, ast.Attribute)
        and node.attr == "anyio"
        and isinstance(node.value, ast.Attribute)
        and node.value.attr == "mark"
        for node in ast.walk(tree)
    )


def test_a_fixture_and_its_test_share_a_loop_whichever_plugin_registers_first(tmp_path: Path) -> None:
    """``-p asyncio`` registers pytest-asyncio before the entry-point plugins, the order that exposed the flake."""
    (tmp_path / "test_marked.py").write_text(MARKED_TEST_WITH_ASYNC_FIXTURE)

    result = subprocess.run(
        [
            sys.executable, "-m", "pytest", "-c", str(PACKAGE_CONFIG), "--rootdir", str(tmp_path),
            "-p", "no:cacheprovider", "-p", "asyncio", str(tmp_path / "test_marked.py"),
        ],
        capture_output=True, text=True, cwd=tmp_path, check=False,
    )

    assert result.returncode == 0, result.stdout + result.stderr


def test_no_test_is_marked_for_the_anyio_plugin() -> None:
    """pytest-asyncio runs the async tests; a ``@pytest.mark.anyio`` mark would mean nothing and invite the flake back."""
    marked = sorted(
        path.name
        for path in TESTS_DIR.glob("test_*.py")
        if path.name != Path(__file__).name and _uses_anyio_marker(ast.parse(path.read_text(encoding="utf-8")))
    )

    assert marked == []

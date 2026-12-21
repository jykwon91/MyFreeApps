"""The boot guard refuses a pgvector without iterative ivfflat scans (< 0.8.0)."""
from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest

from app.core.pgvector_version import parse_pgvector_version, supports_iterative_scans
from app.services.system import pgvector_guard
from app.services.system.pgvector_guard import PgvectorTooOldError, check_pgvector_version

_APP = Path(__file__).resolve().parent.parent / "app"


@pytest.mark.parametrize(
    ("version", "expected"),
    [("0.8.1", (0, 8, 1)), ("0.8", (0, 8, 0)), ("0.10.2", (0, 10, 2)), (" 1.0.0 ", (1, 0, 0)), ("dev", None), ("", None)],
)
def test_parse(version: str, expected: tuple[int, int, int] | None) -> None:
    assert parse_pgvector_version(version) == expected


@pytest.mark.parametrize(
    ("version", "supported"),
    [("0.5.1", False), ("0.7.4", False), ("0.8.0", True), ("0.8.1", True), ("0.10.0", True), ("1.0.0", True), ("dev", False)],
)
def test_supports_iterative_scans(version: str, supported: bool) -> None:
    assert supports_iterative_scans(version) is supported


class TestCheckPgvectorVersion:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("installed", ["0.8.0", "0.8.2", "0.10.0"])
    async def test_passes_on_a_supported_version(self, installed: str) -> None:
        with patch.object(pgvector_guard.pgvector_repository, "get_installed_version", AsyncMock(return_value=installed)):
            await check_pgvector_version()

    @pytest.mark.asyncio
    @pytest.mark.parametrize("installed", ["0.5.1", "0.7.4"])
    async def test_fails_loud_on_an_old_version(self, installed: str) -> None:
        with patch.object(pgvector_guard.pgvector_repository, "get_installed_version", AsyncMock(return_value=installed)):
            with pytest.raises(PgvectorTooOldError, match=installed):
                await check_pgvector_version()

    @pytest.mark.asyncio
    async def test_fails_loud_when_the_extension_is_missing(self) -> None:
        with patch.object(pgvector_guard.pgvector_repository, "get_installed_version", AsyncMock(return_value=None)):
            with pytest.raises(PgvectorTooOldError, match="not installed"):
                await check_pgvector_version()

    @pytest.mark.asyncio
    async def test_passes_against_the_test_database(self, db) -> None:
        """CI and local test databases run a pgvector that supports iterative scans."""
        await check_pgvector_version()


@pytest.mark.parametrize("path", ["main.py", "workers/discovery_scheduler_worker.py"])
def test_every_process_that_scores_runs_the_guard(path: str) -> None:
    """Both the API and the scheduler worker (which scores after fetching) check at boot."""
    assert "await check_pgvector_version()" in (_APP / path).read_text()

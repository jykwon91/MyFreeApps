"""The admin database API is gone, and a server env file that still names its key boots."""
from pathlib import Path

import pytest

from app.core.config import Settings
from app.main import app


def test_no_admin_database_route_is_mounted() -> None:
    assert [path for path in app.openapi()["paths"] if path.startswith("/admin/db")] == []


def test_settings_ignore_a_leftover_admin_api_key(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("ADMIN_API_KEY=placeholder\n")
    monkeypatch.setenv("ADMIN_API_KEY", "placeholder")

    loaded = Settings(_env_file=(".env", env_file))

    assert not hasattr(loaded, "admin_api_key")

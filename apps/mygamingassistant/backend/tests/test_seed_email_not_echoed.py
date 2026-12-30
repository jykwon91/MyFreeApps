"""A mistyped SEED_USER_EMAIL is still the operator's address: the boot guard names the setting, never its value.

The production exception reaches docker logs and Sentry; the development log line reaches the console and Sentry.
"""
from __future__ import annotations

import logging
from unittest.mock import AsyncMock

import pytest

from app import main
from app.services.user.seed_user_service import SeedUserInvalidEmailError

# Invalid (no dot in the domain), and distinctive enough that any echo of it is found.
_MISTYPED = "owner.private@mistyped-host"


@pytest.fixture(autouse=True)
def _mistyped_seed(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    seed = AsyncMock()
    monkeypatch.setattr(main, "seed_operator_user", seed)
    monkeypatch.setattr(main.settings, "seed_user_email", _MISTYPED)
    monkeypatch.setattr(main.settings, "seed_user_password_hash", "$2b$12$" + "a" * 53)
    return seed


async def test_production_refuses_to_boot_without_echoing_the_address(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, _mistyped_seed: AsyncMock,
) -> None:
    monkeypatch.setattr(main.settings, "environment", "production")

    with caplog.at_level(logging.DEBUG), pytest.raises(SeedUserInvalidEmailError) as raised:
        await main._seed_operator_if_configured()

    assert "SEED_USER_EMAIL" in str(raised.value)
    assert _MISTYPED not in str(raised.value)
    assert "owner.private" not in caplog.text
    _mistyped_seed.assert_not_called()


async def test_development_skips_the_seed_without_logging_the_address(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, _mistyped_seed: AsyncMock,
) -> None:
    monkeypatch.setattr(main.settings, "environment", "development")

    with caplog.at_level(logging.DEBUG):
        await main._seed_operator_if_configured()

    assert "SEED_USER_EMAIL is not a valid email address" in caplog.text
    assert "owner.private" not in caplog.text
    _mistyped_seed.assert_not_called()

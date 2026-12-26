"""The admin-key boot guard: unset disables the gate and boots; a set key needs 32+ characters."""
from __future__ import annotations

import pytest

from app.core.admin_key_boot_guard import check_admin_api_key_strength
from app.core.admin_key_weak_error import AdminApiKeyTooShortError
from app.core.config import ADMIN_API_KEY_MIN_LENGTH, settings


def test_the_minimum_is_32() -> None:
    assert ADMIN_API_KEY_MIN_LENGTH == 32


def test_unset_key_boots_because_the_gate_is_then_disabled() -> None:
    check_admin_api_key_strength(admin_api_key="")


def test_a_key_of_exactly_the_minimum_boots() -> None:
    check_admin_api_key_strength(admin_api_key="k" * 32)


@pytest.mark.parametrize("length", [1, 31], ids=["one-char", "one-short"])
def test_a_key_below_the_minimum_refuses_and_names_the_env_var(length: int) -> None:
    with pytest.raises(AdminApiKeyTooShortError, match="ADMIN_API_KEY"):
        check_admin_api_key_strength(admin_api_key="k" * length)


def test_a_blank_key_is_set_and_too_short() -> None:
    with pytest.raises(AdminApiKeyTooShortError):
        check_admin_api_key_strength(admin_api_key="   ")


def test_the_error_never_contains_the_key() -> None:
    secret = "s3cr3t-short-value"
    with pytest.raises(AdminApiKeyTooShortError) as exc:
        check_admin_api_key_strength(admin_api_key=secret)
    assert secret not in str(exc.value)


def test_the_test_environment_leaves_the_key_unset_so_the_api_boots() -> None:
    check_admin_api_key_strength(admin_api_key=settings.admin_api_key)


async def test_the_api_startup_refuses_a_short_key(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.main import _on_startup

    monkeypatch.setattr("app.main.settings.admin_api_key", "k" * 31)
    with pytest.raises(AdminApiKeyTooShortError):
        await _on_startup()

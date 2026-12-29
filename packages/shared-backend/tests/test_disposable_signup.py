"""The shared sign-up assertion reports the real failure, even when its own cleanup breaks."""
import sys
from types import ModuleType
from unittest.mock import AsyncMock, MagicMock

import pytest
from platform_shared.testing.disposable_signup import assert_disposable_signup_refused
from sqlalchemy import Column, String
from sqlalchemy.orm import declarative_base

_Base = declarative_base()


class _User(_Base):  # type: ignore[valid-type, misc]
    __tablename__ = "users"
    id = Column(String, primary_key=True)


def _db(cleanup_error: Exception | None) -> AsyncMock:
    db = AsyncMock()
    ids = MagicMock()
    ids.scalars.return_value = []
    db.execute.side_effect = [ids, cleanup_error or MagicMock()]
    return db


def _fake_app_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    """The helper patches ``app.core.auth.send_verification_email`` of whichever app runs it."""
    auth = ModuleType("app.core.auth")
    auth.send_verification_email = AsyncMock()  # type: ignore[attr-defined]
    for name, module in (("app", ModuleType("app")), ("app.core", ModuleType("app.core")), ("app.core.auth", auth)):
        monkeypatch.setitem(sys.modules, name, module)
    sys.modules["app"].core = sys.modules["app.core"]  # type: ignore[attr-defined]
    sys.modules["app.core"].auth = auth  # type: ignore[attr-defined]


async def test_a_signup_that_was_accepted_fails_with_the_assertion_not_the_cleanup_error(
    caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_app_auth(monkeypatch)
    client = AsyncMock()
    client.post.return_value = MagicMock(status_code=201, text="created")
    with pytest.raises(AssertionError, match="created"):
        await assert_disposable_signup_refused(client, _db(RuntimeError("db gone")), _User, "x@mailinator.com")
    assert "couldn't remove the users" in caplog.text

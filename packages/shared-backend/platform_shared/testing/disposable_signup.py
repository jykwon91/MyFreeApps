"""The sign-up assertion every app with a public ``/auth/register`` runs for a disposable inbox.

The app's test supplies its client, its database session and its User model; this checks the
shared refusal (a 422 on the email field, no mail, no user row) and removes any user a regression
let through, since fastapi-users commits inside the test's session and a failing test would
otherwise leave the account behind.
"""
import logging
import uuid
from unittest.mock import AsyncMock, patch

from httpx import AsyncClient
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.schemas.registration_email import DISPOSABLE_EMAIL_REJECTED_MESSAGE

DISPOSABLE_SIGNUP_ADDRESSES = ["someone@mailinator.com", "Someone@Guerrillamail.COM", "alias@jason.33mail.com"]
logger = logging.getLogger(__name__)
_PASSWORD = "Correct-Horse-Battery-9"
# Every app's UserManager sends the verification mail through this name in app.core.auth.
_SEND_VERIFICATION_EMAIL = "app.core.auth.send_verification_email"


async def assert_disposable_signup_refused(client: AsyncClient, db: AsyncSession, user_model: type, email: str) -> None:
    existing = set((await db.execute(select(user_model.id))).scalars())
    send = AsyncMock()
    try:
        with patch(_SEND_VERIFICATION_EMAIL, send):
            response = await client.post("/auth/register", json={"email": email, "password": _PASSWORD})
        assert response.status_code == 422, response.text
        [error] = response.json()["detail"]
        assert (error["loc"], error["type"], error["msg"]) == (
            ["body", "email"], "disposable_email", DISPOSABLE_EMAIL_REJECTED_MESSAGE,
        )
        send.assert_not_awaited()
        assert set((await db.execute(select(user_model.id))).scalars()) == existing
    finally:
        await _remove_new_users(db, user_model, existing)


async def _remove_new_users(db: AsyncSession, user_model: type, existing: set[uuid.UUID]) -> None:
    """Best effort: a cleanup error is logged, so it can't replace the assertion that is already failing."""
    try:
        await db.execute(delete(user_model).where(user_model.id.not_in(existing)))
        await db.commit()
    except Exception:
        logger.exception("couldn't remove the users a disposable sign-up created")

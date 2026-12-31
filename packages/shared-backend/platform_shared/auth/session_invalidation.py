"""Signing a user out of every token issued before a credential change.

JWTs can't be revoked individually, so each user carries a cutoff:
``auth_valid_after``. Tokens issued before it stop working. NULL means no
cutoff, so existing users keep their sessions when this first deploys.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, ClassVar

from sqlalchemy import DateTime
from sqlalchemy.orm import Mapped, mapped_column


class SessionInvalidationMixin:
    """Adds the cutoff column to an app's ``User`` model."""

    auth_valid_after: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )

    # When a sign-in was accepted, set by the account guard with the row locked. Not a
    # column: it goes from there to the login's token, on the object fastapi-users
    # hands from one to the other.
    login_accepted_at: ClassVar[datetime | None] = None


def session_cutoff_now() -> datetime:
    """The value to store when every existing token should stop working."""
    return datetime.now(timezone.utc)


def sessions_ended_since(user: Any, checked_user: Any) -> bool:
    """Whether a password reset or a 2FA change landed after ``checked_user`` was read.

    ``user`` is the same row, read again and locked. Both changes move the cutoff.
    Anything approved for the earlier state would otherwise be newer than the cutoff
    meant to end it.
    """
    return user.auth_valid_after != checked_user.auth_valid_after


def is_issued_before_cutoff(issued_at: int, cutoff: datetime) -> bool:
    """Whether a token's whole-second ``iat`` predates ``cutoff``.

    Compares whole seconds so the token issued right after a change, in the same
    second, still works. A token from earlier in that second survives too, which
    is the cost of ``iat`` having no finer resolution.
    """
    return issued_at < int(cutoff.timestamp())


__all__ = ["SessionInvalidationMixin", "is_issued_before_cutoff", "session_cutoff_now", "sessions_ended_since"]

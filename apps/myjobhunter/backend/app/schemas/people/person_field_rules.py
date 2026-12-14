"""Validators shared by the person request schemas."""
from __future__ import annotations

from app.core.enums import ContactRole, PersonStatus
from app.core.linkedin_profile import parse_linkedin_profile
from app.core.person_limits import LINKEDIN_URL_PROBLEM


def blank_to_none(value: object) -> object:
    if isinstance(value, str) and not value.strip():
        return None
    return value


def known_role(value: str | None) -> str | None:
    if value is not None and value not in ContactRole.ALL:
        raise ValueError(f"role must be one of {ContactRole.ALL}, got {value!r}")
    return value


def known_status(value: str | None) -> str:
    """A status can be changed but never cleared."""
    if value not in PersonStatus.ALL:
        raise ValueError(f"status must be one of {PersonStatus.ALL}, got {value!r}")
    return value


def canonical_linkedin_url(value: str | None) -> str | None:
    if value is None:
        return None
    profile = parse_linkedin_profile(value)
    if profile is None:
        raise ValueError(LINKEDIN_URL_PROBLEM)
    return profile.url

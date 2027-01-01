"""The Postgres database a conformance test reads, already migrated to ``head``."""
from __future__ import annotations

import os

import pytest
from sqlalchemy import make_url


def migrated_database_url(*env_names: str) -> str:
    """The first of ``env_names`` that is set, as an asyncpg URL (whichever driver the variable names).

    CI migrates its database (``alembic upgrade head``) before pytest and sets the variable, so there a
    missing one fails the test: a conformance test must not stop running without anyone noticing.
    Locally it is skipped.
    """
    for name in env_names:
        value = os.environ.get(name)
        if value:
            return make_url(value).set(drivername="postgresql+asyncpg").render_as_string(hide_password=False)
    message = f"none of {', '.join(env_names)} is set"
    if os.environ.get("CI", "").lower() in ("true", "1"):
        pytest.fail(message)
    pytest.skip(message)

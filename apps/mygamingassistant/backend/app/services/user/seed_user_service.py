"""Seed the single operator user once per deployment.

MyGamingAssistant is single-user: registration is disabled at the route level. On every startup the
lifespan calls ``seed_operator_user()``, which runs the shared once-per-deployment seed
(``platform_shared.services.operator_seed_service``): it creates the operator only while the
deployment has never been seeded (no row in ``operator_seed``), so an owner who deletes their account
in the app stays deleted across restarts. A deployment that already has its operator but no marker
yet (upgrading) records the marker and changes nothing else.

To bring the account back on purpose, the operator runs ``python -m app.cli seed-operator``
(see CLAUDE.md): it creates the operator from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH even though
the marker is set, and refuses when an account with that email exists.

Boot guards (enforced in main.py _on_startup):
  - In production (ENVIRONMENT=production): if SEED_USER_EMAIL or
    SEED_USER_PASSWORD_HASH is empty the startup raises SeedUserNotConfiguredError
    so the deploy healthcheck fails immediately rather than booting a server
    the operator can never log into.
  - In production: if SEED_USER_EMAIL is set but not a syntactically valid
    email, the startup raises SeedUserInvalidEmailError. fastapi-users
    serializes the operator through an ``EmailStr`` field (UserRead), so an
    invalid address makes ``GET /users/me`` return 500 on every authenticated
    request — a silent, hard-to-diagnose failure. Fail loud at boot instead.
  - In development: if either var is empty OR the email is invalid, log and
    skip the seed (do not create an operator that 500s /users/me).

The password is stored as a bcrypt hash. Never store plaintext.

To generate the hash:
    python -c "import bcrypt, getpass; print(bcrypt.hashpw(getpass.getpass().encode(), bcrypt.gensalt()).decode())"

Then set SEED_USER_PASSWORD_HASH in backend/.env.docker.
"""
from functools import partial

from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome
from platform_shared.repositories import operator_seed_repo
from platform_shared.services.operator_seed_service import seed_operator_once
# Extracted to platform_shared when the multi-user SEED_ADMIN_* standard became
# the second consumer (auto-promote rule). Re-exported so existing imports of
# app.services.user.seed_user_service.is_valid_seed_email keep working.
from platform_shared.services.seed_admin_service import is_valid_seed_email  # noqa: F401

from app.db.session import unit_of_work
from app.repositories.user import user_repo

# The advisory-lock namespace of this app's seed: a deployed contract, never change it.
_SEED_LOCK_NAMESPACE = operator_seed_repo.lock_namespace("mga")


class SeedUserNotConfiguredError(RuntimeError):
    """Raised in production when SEED_USER_EMAIL or SEED_USER_PASSWORD_HASH is empty."""


class SeedUserInvalidEmailError(RuntimeError):
    """Raised in production when SEED_USER_EMAIL is set but not a valid email."""


async def seed_operator_user(email: str, hashed_password: str, *, force: bool = False) -> OperatorSeedOutcome:
    """Create the operator when this deployment has never been seeded; safe on every boot.

    Args:
        email: The operator's email address (from SEED_USER_EMAIL).
        hashed_password: A bcrypt hash (from SEED_USER_PASSWORD_HASH).
        force: Seed even though the deployment was seeded before. Only the ``seed-operator``
            command passes it, on the operator's say-so.
    """
    async with unit_of_work() as db:
        return await seed_operator_once(
            db,
            lock_namespace=_SEED_LOCK_NAMESPACE,
            find_operator=partial(user_repo.get_by_email, email=email),
            create_operator=partial(user_repo.create_seed_user, email=email, hashed_password=hashed_password),
            force=force,
        )

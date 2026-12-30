"""Seed the single operator user once per deployment.

MyQuickList is single-user: registration is disabled at the route level. On every startup the
lifespan calls ``seed_operator_user()``. It creates the operator only while the deployment has
never been seeded (no row in ``operator_seed``), so an owner who deletes their account in the app
stays deleted across restarts. A deployment that already has its operator but no marker yet
(upgrading) records the marker and changes nothing else.

To bring the account back on purpose, the operator runs ``python -m app.cli seed-operator``
(see CLAUDE.md): it creates the operator from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH even though
the marker is set, and refuses when an account with that email exists.

Boot guard (enforced in main.py _on_startup):
  - In production (ENVIRONMENT=production): if SEED_USER_EMAIL or
    SEED_USER_PASSWORD_HASH is empty the startup raises SeedUserNotConfiguredError
    so the deploy healthcheck fails immediately rather than booting a server
    the operator can never log into.
  - In development: if either var is empty, log a WARNING and skip the seed.

The password is stored as a bcrypt hash. Never store plaintext.

To generate the hash:
    python -c "from passlib.context import CryptContext; \
      ctx = CryptContext(schemes=['bcrypt']); \
      print(ctx.hash('your-password'))"

Then set SEED_USER_PASSWORD_HASH in backend/.env.docker.
"""
import logging

from app.core.seed_outcome import SeedOutcome
from app.db.session import unit_of_work
from app.repositories.system import operator_seed_repo
from app.repositories.user import user_repo

logger = logging.getLogger(__name__)


class SeedUserNotConfiguredError(RuntimeError):
    """Raised in production when SEED_USER_EMAIL or SEED_USER_PASSWORD_HASH is empty."""


async def seed_operator_user(email: str, hashed_password: str, *, force: bool = False) -> SeedOutcome:
    """Create the operator when this deployment has never been seeded; safe on every boot.

    Args:
        email: The operator's email address (from SEED_USER_EMAIL).
        hashed_password: A bcrypt hash (from SEED_USER_PASSWORD_HASH).
        force: Seed even though the deployment was seeded before. Only the ``seed-operator``
            command passes it, on the operator's say-so.
    """
    async with unit_of_work() as db:
        # Every worker boots this; the second waits here, then sees the first one's rows.
        await operator_seed_repo.lock_seed(db)
        if not force and await operator_seed_repo.is_seeded(db):
            logger.info("seed_operator_user: deployment already seeded -- skipping")
            return SeedOutcome.ALREADY_SEEDED

        existing = await user_repo.get_by_email(db, email)
        if existing is not None:
            await operator_seed_repo.mark_seeded(db)
            if force:
                logger.warning("seed_operator_user: user_id=%s already holds that email -- nothing created", existing.id)
                return SeedOutcome.EMAIL_TAKEN
            logger.info("seed_operator_user: user_id=%s already exists -- recorded the seed", existing.id)
            return SeedOutcome.ADOPTED_EXISTING

        user = await user_repo.create_seed_user(db, email=email, hashed_password=hashed_password)
        await operator_seed_repo.mark_seeded(db)
        logger.info("seed_operator_user: created operator user_id=%s", user.id)
        return SeedOutcome.CREATED

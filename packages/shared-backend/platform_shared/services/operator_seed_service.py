"""Seed a single-user app's operator account once per deployment.

Single-user apps mount no register route; the operator's account is created at boot from
``SEED_USER_EMAIL`` + ``SEED_USER_PASSWORD_HASH``. Seeding whenever that email has no account would
recreate, empty, an account the owner deleted in the app. So the seed is recorded in the
``operator_seed`` marker (``platform_shared.db.models.operator_seed``), and the boot seed creates the
operator only while it is absent:

- no marker, no operator: create the operator and record the seed (a fresh deployment)
- no marker, operator exists (a deployment upgrading to the marker): record the seed, nothing else
- marker present: do nothing

The app's ``python -m app.cli seed-operator`` passes ``force=True`` to recreate the operator on
purpose (``platform_shared.cli.seed_operator_command``); it still refuses when the email has an account.
"""
import logging
from collections.abc import Awaitable, Callable

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome
from platform_shared.core.seeded_operator import SeededOperator
from platform_shared.repositories import operator_seed_repo

logger = logging.getLogger(__name__)

FindOperator = Callable[[AsyncSession], Awaitable[SeededOperator | None]]
CreateOperator = Callable[[AsyncSession], Awaitable[SeededOperator]]


async def seed_operator_once(
    db: AsyncSession,
    *,
    lock_namespace: int,
    find_operator: FindOperator,
    create_operator: CreateOperator,
    force: bool = False,
) -> OperatorSeedOutcome:
    """Create the operator when this deployment has never been seeded; safe on every boot.

    Runs in the caller's transaction, which must commit afterwards: the advisory lock it takes
    first is held until then, so a second worker booting at the same time waits and then sees the
    first one's operator and marker.

    Args:
        lock_namespace: ``operator_seed_repo.lock_namespace(<app key>)``.
        find_operator: Returns the account holding the seed email, or None.
        create_operator: Inserts the operator account and returns it.
        force: Seed even though the deployment was seeded before. Only the ``seed-operator``
            command passes it, on the operator's say-so.
    """
    await operator_seed_repo.lock_seed(db, lock_namespace)
    if not force and await operator_seed_repo.is_seeded(db):
        logger.info("seed_operator: deployment already seeded -- skipping")
        return OperatorSeedOutcome.ALREADY_SEEDED

    existing = await find_operator(db)
    if existing is not None:
        await operator_seed_repo.mark_seeded(db)
        if force:
            logger.warning("seed_operator: user_id=%s already holds that email -- nothing created", existing.id)
            return OperatorSeedOutcome.EMAIL_TAKEN
        logger.info("seed_operator: user_id=%s already exists -- recorded the seed", existing.id)
        return OperatorSeedOutcome.ADOPTED_EXISTING

    user = await create_operator(db)
    await operator_seed_repo.mark_seeded(db)
    logger.info("seed_operator: created operator user_id=%s", user.id)
    return OperatorSeedOutcome.CREATED

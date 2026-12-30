"""``python -m app.cli seed-operator``: recreate a single-user app's operator on purpose.

The boot seed creates the operator once per deployment (``operator_seed_service``), so an owner who
deletes the account in the app stays deleted. This command brings it back from ``SEED_USER_EMAIL`` +
``SEED_USER_PASSWORD_HASH``, empty, and refuses when that email already has an account or either
setting is empty.
"""
from collections.abc import Awaitable, Callable

from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome

SEED_OPERATOR_COMMAND = "seed-operator"
SEED_OPERATOR_HELP = "create the operator account from SEED_USER_* after it was deleted"

SeedOperator = Callable[[str, str], Awaitable[OperatorSeedOutcome]]

_MESSAGES = {
    OperatorSeedOutcome.CREATED: "Created the operator account from SEED_USER_EMAIL; it starts empty.",
    OperatorSeedOutcome.EMAIL_TAKEN: "An account with SEED_USER_EMAIL already exists; nothing was created.",
}
_NOT_CONFIGURED = "SEED_USER_EMAIL and SEED_USER_PASSWORD_HASH must both be set; nothing was created."


async def run_seed_operator(email: str, hashed_password: str, seed: SeedOperator) -> int:
    """Print what happened and return the exit status.

    ``seed`` is the app's forced seed: ``seed(email, hashed_password)`` runs ``seed_operator_once``
    with ``force=True`` in a committing unit of work.
    """
    if not email or not hashed_password:
        print(_NOT_CONFIGURED)
        return 1
    outcome = await seed(email, hashed_password)
    print(_MESSAGES[outcome])
    return 0 if outcome is OperatorSeedOutcome.CREATED else 1

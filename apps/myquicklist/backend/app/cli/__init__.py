"""CLI entry point for MyQuickList backend.

Usage:
    python -m app.cli create-review-user --email <address>
    python -m app.cli disable-review-user --email <address>
    python -m app.cli enable-review-user --email <address>
    python -m app.cli delete-review-user --email <address>
    python -m app.cli seed-operator

seed-operator creates the operator account from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH after it
was deleted in the app: the boot seed never does that again once the deployment has been seeded.

The review account is the one Apple's App Review signs in with (see CLAUDE.md, "Review
account"). create-review-user asks for the password at a hidden prompt, twice: it is never an
argument or an environment variable, and nothing here prints or logs it.
"""
import argparse
import asyncio
import getpass
import sys
from collections.abc import Callable, Sequence

from fastapi_users.exceptions import InvalidPasswordException, UserAlreadyExists

from app.core.config import settings
from app.core.review_user_not_found_error import ReviewUserNotFoundError
from app.core.review_user_outcome import ReviewUserOutcome
from app.core.review_user_refused_error import ReviewUserRefusedError
from app.core.seed_outcome import SeedOutcome
from app.services.user import review_user_service, seed_user_service

CREATE = "create-review-user"
DISABLE = "disable-review-user"
ENABLE = "enable-review-user"
DELETE = "delete-review-user"
SEED_OPERATOR = "seed-operator"

_SEED_MESSAGES = {
    SeedOutcome.CREATED: "Created the operator account from SEED_USER_EMAIL; it starts empty.",
    SeedOutcome.EMAIL_TAKEN: "An account with SEED_USER_EMAIL already exists; nothing was created.",
}
_SEED_NOT_CONFIGURED = "SEED_USER_EMAIL and SEED_USER_PASSWORD_HASH must both be set; nothing was created."

PasswordPrompt = Callable[[str], str]

_CREATE_MESSAGES = {
    ReviewUserOutcome.CREATED: "Created the review account.",
    ReviewUserOutcome.EXISTS: "The review account already exists; its sample notes are in place.",
    ReviewUserOutcome.EXISTS_DISABLED: (
        "The review account already exists but is switched OFF (its password is unchanged). "
        f"Run `{ENABLE} --email <address>` to let it sign in."
    ),
}


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command")
    for name, summary in (
        (CREATE, "create the App Review account with sample notes (idempotent)"),
        (DISABLE, "switch the review account off"),
        (ENABLE, "switch the review account back on"),
        (DELETE, "delete the review account and everything it owns"),
    ):
        command = commands.add_parser(name, help=summary)
        command.add_argument("--email", required=True, help="an address you control")
    commands.add_parser(SEED_OPERATOR, help="create the operator account from SEED_USER_* after it was deleted")
    return parser


async def _seed_operator() -> int:
    if not settings.seed_user_email or not settings.seed_user_password_hash:
        print(_SEED_NOT_CONFIGURED)
        return 1
    outcome = await seed_user_service.seed_operator_user(
        settings.seed_user_email, settings.seed_user_password_hash, force=True,
    )
    print(_SEED_MESSAGES[outcome])
    return 0 if outcome is SeedOutcome.CREATED else 1


def _read_new_password(prompt: PasswordPrompt) -> str | None:
    password = prompt("Review account password: ")
    if prompt("Type it again: ") != password:
        print("The two entries differ; nothing was created.")
        return None
    return password


async def run(argv: Sequence[str], prompt: PasswordPrompt = getpass.getpass) -> int:
    """Run one command and return the exit status; ``prompt`` reads a hidden line."""
    args = _parser().parse_args(argv)
    if args.command is None:
        print("Available commands: " + ", ".join((CREATE, DISABLE, ENABLE, DELETE, SEED_OPERATOR)))
        return 0
    if args.command == SEED_OPERATOR:
        return await _seed_operator()
    try:
        if args.command == CREATE:
            password = _read_new_password(prompt)
            if password is None:
                return 1
            outcome = await review_user_service.create_review_user(args.email, password)
            print(_CREATE_MESSAGES[outcome])
        elif args.command == ENABLE:
            await review_user_service.enable_review_user(args.email)
            print("The review account is switched on.")
        elif args.command == DISABLE:
            await review_user_service.disable_review_user(args.email)
            print("The review account is switched off.")
        else:
            await review_user_service.delete_review_user(args.email)
            print("The review account and its data are deleted.")
    except (ReviewUserRefusedError, ReviewUserNotFoundError) as exc:
        print(str(exc))
        return 1
    except InvalidPasswordException as exc:
        print(f"That password was refused: {exc.reason}")
        return 1
    except UserAlreadyExists:
        print("That address belongs to another account.")
        return 1
    return 0


def main() -> None:
    sys.exit(asyncio.run(run(sys.argv[1:])))

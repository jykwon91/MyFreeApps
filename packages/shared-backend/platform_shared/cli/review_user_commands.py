"""``python -m app.cli create-review-user | disable-review-user | enable-review-user | delete-review-user``.

The review account is the one Apple's App Review signs in with. ``create-review-user`` asks for the
password at a hidden prompt, twice: it is never an argument or an environment variable, and nothing
here prints or logs it. An app's CLI registers the commands with ``add_review_commands`` and hands
the parsed command to ``run_review_command`` with its ``ReviewUserService``.
"""
from __future__ import annotations

import argparse
import getpass
from collections.abc import Callable

from fastapi_users.exceptions import InvalidPasswordException, UserAlreadyExists

from platform_shared.core.review_user_not_found_error import ReviewUserNotFoundError
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.services.review_user_service import ReviewUserService

CREATE = "create-review-user"
DISABLE = "disable-review-user"
ENABLE = "enable-review-user"
DELETE = "delete-review-user"
REVIEW_COMMANDS = (CREATE, DISABLE, ENABLE, DELETE)

PasswordPrompt = Callable[[str], str]

_HELP = {
    CREATE: "create the App Review account with sample data (idempotent)",
    DISABLE: "switch the review account off",
    ENABLE: "switch the review account back on",
    DELETE: "delete the review account and everything it owns",
}
_CREATE_MESSAGES = {
    ReviewUserOutcome.CREATED: "Created the review account.",
    ReviewUserOutcome.EXISTS: "The review account already exists; its sample data is in place.",
    ReviewUserOutcome.EXISTS_DISABLED: (
        "The review account already exists but is switched OFF (its password is unchanged). "
        f"Run `{ENABLE} --email <address>` to let it sign in."
    ),
}


def add_review_commands(commands: argparse._SubParsersAction[argparse.ArgumentParser]) -> None:
    """Register the four commands, each taking ``--email``, on an app's subparsers."""
    for name in REVIEW_COMMANDS:
        command = commands.add_parser(name, help=_HELP[name])
        command.add_argument("--email", required=True, help="an address you control")


def _read_new_password(prompt: PasswordPrompt) -> str | None:
    password = prompt("Review account password: ")
    if prompt("Type it again: ") != password:
        print("The two entries differ; nothing was created.")
        return None
    return password


async def run_review_command(
    service: ReviewUserService, command: str, email: str, prompt: PasswordPrompt = getpass.getpass,
) -> int:
    """Run one review command and return the exit status; ``prompt`` reads a hidden line."""
    try:
        if command == CREATE:
            password = _read_new_password(prompt)
            if password is None:
                return 1
            outcome = await service.create_review_user(email, password)
            print(_CREATE_MESSAGES[outcome])
        elif command == ENABLE:
            await service.enable_review_user(email)
            print("The review account is switched on.")
        elif command == DISABLE:
            await service.disable_review_user(email)
            print("The review account is switched off.")
        else:
            await service.delete_review_user(email)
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

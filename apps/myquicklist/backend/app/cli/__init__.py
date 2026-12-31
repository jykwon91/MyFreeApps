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
from collections.abc import Sequence
from functools import partial

from platform_shared.cli.review_user_commands import (
    REVIEW_COMMANDS,
    PasswordPrompt,
    add_review_commands,
    run_review_command,
)
from platform_shared.cli.seed_operator_command import SEED_OPERATOR_COMMAND, SEED_OPERATOR_HELP, run_seed_operator

from app.core.config import settings
from app.services.user import review_user_service, seed_user_service

SEED_OPERATOR = SEED_OPERATOR_COMMAND


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command")
    add_review_commands(commands)
    commands.add_parser(SEED_OPERATOR, help=SEED_OPERATOR_HELP)
    return parser


async def _seed_operator() -> int:
    return await run_seed_operator(
        settings.seed_user_email,
        settings.seed_user_password_hash,
        partial(seed_user_service.seed_operator_user, force=True),
    )


async def run(argv: Sequence[str], prompt: PasswordPrompt = getpass.getpass) -> int:
    """Run one command and return the exit status; ``prompt`` reads a hidden line."""
    args = _parser().parse_args(argv)
    if args.command is None:
        print("Available commands: " + ", ".join((*REVIEW_COMMANDS, SEED_OPERATOR)))
        return 0
    if args.command == SEED_OPERATOR:
        return await _seed_operator()
    return await run_review_command(review_user_service.service, args.command, args.email, prompt)


def main() -> None:
    sys.exit(asyncio.run(run(sys.argv[1:])))

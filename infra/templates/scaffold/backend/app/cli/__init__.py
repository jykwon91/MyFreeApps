"""CLI entry point for __APP_DISPLAY_NAME__ backend.

Add app-specific commands below.

Usage:
    python -m app.cli seed-operator

seed-operator creates the operator account from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH after it
was deleted in the app: the boot seed never does that again once the deployment has been seeded.
"""
import argparse
import asyncio
import sys
from collections.abc import Sequence
from functools import partial

from platform_shared.cli.seed_operator_command import SEED_OPERATOR_COMMAND, SEED_OPERATOR_HELP, run_seed_operator

from app.core.config import settings
from app.services.user import seed_user_service

SEED_OPERATOR = SEED_OPERATOR_COMMAND
_COMMANDS = (SEED_OPERATOR,)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", epilog="Available commands: " + ", ".join(_COMMANDS))
    commands = parser.add_subparsers(dest="command")
    commands.add_parser(SEED_OPERATOR, help=SEED_OPERATOR_HELP)
    return parser


async def run(argv: Sequence[str]) -> int:
    """Run one command and return the exit status."""
    args = _parser().parse_args(argv)
    if args.command is None:
        print("Available commands: " + ", ".join(_COMMANDS))
        return 0
    return await run_seed_operator(
        settings.seed_user_email,
        settings.seed_user_password_hash,
        partial(seed_user_service.seed_operator_user, force=True),
    )


def main() -> None:
    sys.exit(asyncio.run(run(sys.argv[1:])))

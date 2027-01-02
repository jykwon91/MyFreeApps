"""CLI entry point for MyRecipes backend.

Usage:
    python -m app.cli create-review-user --email <address>
    python -m app.cli disable-review-user --email <address>
    python -m app.cli enable-review-user --email <address>
    python -m app.cli delete-review-user --email <address>

The review account is the one Apple's App Review signs in with (see CLAUDE.md, "Review account").
create-review-user asks for the password at a hidden prompt, twice: it is never an argument or an
environment variable, and nothing here prints or logs it.
"""
import argparse
import asyncio
import getpass
import sys
from collections.abc import Sequence

from platform_shared.cli.review_user_commands import (
    REVIEW_COMMANDS,
    PasswordPrompt,
    add_review_commands,
    run_review_command,
)

from app.services.user import review_user_service


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    add_review_commands(parser.add_subparsers(dest="command"))
    return parser


async def run(argv: Sequence[str], prompt: PasswordPrompt = getpass.getpass) -> int:
    """Run one command and return the exit status; ``prompt`` reads a hidden line."""
    args = _parser().parse_args(argv)
    if args.command is None:
        print("Available commands: " + ", ".join(REVIEW_COMMANDS))
        return 0
    return await run_review_command(review_user_service.service, args.command, args.email, prompt)


def main() -> None:
    sys.exit(asyncio.run(run(sys.argv[1:])))

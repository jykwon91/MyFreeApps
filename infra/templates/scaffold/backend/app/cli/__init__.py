"""CLI entry point for __APP_DISPLAY_NAME__ backend.

Add app-specific commands below.

Usage:
    python -m app.cli <command>
"""
import argparse
import sys


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli", epilog="Available commands: (none yet)")
    parser.add_argument("command", nargs="?", help="the command to run")
    command = parser.parse_args().command

    if command is None:
        print("Available commands: (none yet)")
        print("Add commands in app/cli/__init__.py")
        sys.exit(0)

    print(f"Unknown command: {command!r}")
    sys.exit(1)

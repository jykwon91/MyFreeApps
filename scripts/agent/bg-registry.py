#!/usr/bin/env python3
"""Record background processes in ~/.claude/BACKGROUND_PROCESSES.md.

  bg-registry.py start "<title>" --session ID --why TEXT --stop CMD --writes TEXT \
      [--effects TEXT] [--deadline TEXT]
  bg-registry.py stop "<title>" [--outcome TEXT]

Register before launching. BG_REGISTRY overrides the file (tests).
"""
import argparse
import datetime
import os
import sys
from pathlib import Path

from file_lock import locked


def registry_path() -> Path:
    return Path(os.environ.get("BG_REGISTRY") or Path.home() / ".claude" / "BACKGROUND_PROCESSES.md")


def now() -> str:
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M")


def start(text: str, args: argparse.Namespace) -> str:
    row = "\n".join(
        [
            f"## ACTIVE: {args.title} (session {args.session})",
            "",
            f"- **Started:** {now()}; PID: see the stop command",
            f"- **What/Why:** {args.why}",
            f"- **Stop:** {args.stop}",
            f"- **Writes:** {args.writes}",
            f"- **Side effects:** {args.effects}; **Deadline:** {args.deadline}; **Hidden:** yes",
            "",
            "",
        ]
    )
    return row + text


def stop(text: str, args: argparse.Namespace) -> str:
    prefix = f"## ACTIVE: {args.title} (session "
    lines = text.split("\n")
    for index, line in enumerate(lines):
        if line.startswith(prefix):
            lines[index] = "## STOPPED: " + line.removeprefix("## ACTIVE: ")
            lines[index + 1 : index + 1] = ["", f"- **Outcome:** {now()}, {args.outcome}"]
            return "\n".join(lines)
    sys.exit(f"no active row titled: {args.title}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("start")
    add.add_argument("title")
    for name in ("--session", "--why", "--stop", "--writes"):
        add.add_argument(name, required=True)
    add.add_argument("--effects", default="read-only probes")
    add.add_argument("--deadline", default="stopped when the task ends")
    add.set_defaults(change=start)
    end = commands.add_parser("stop")
    end.add_argument("title")
    end.add_argument("--outcome", default="stopped")
    end.set_defaults(change=stop)
    args = parser.parse_args()

    path = registry_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    # Several agents write at once: hold a lock across the read and the write.
    with locked(Path(f"{path}.lock")):
        text = path.read_text(encoding="utf-8") if path.exists() else ""
        path.write_text(args.change(text, args), encoding="utf-8")


if __name__ == "__main__":
    main()

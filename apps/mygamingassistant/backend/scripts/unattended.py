"""Steps only a person may take: the daily refresh runs with ``MGA_UNATTENDED=1`` (set by ``wow_refresh/daily/run.ps1``)."""
from __future__ import annotations

import os

UNATTENDED_ENV = "MGA_UNATTENDED"


def refuse_when_unattended(step: str) -> None:
    """Stop the run when it is the unattended daily one: accepting a changed upstream is a person's call, never a scheduled agent's."""
    if os.environ.get(UNATTENDED_ENV, "") not in ("", "0"):
        raise SystemExit(f"{step} is for a person to run, never the unattended daily refresh ({UNATTENDED_ENV} is set). Leave the PR open and say why.")

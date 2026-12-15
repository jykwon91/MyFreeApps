"""Steps only a person may take: the daily refresh runs with ``MGA_UNATTENDED=1`` (set by ``wow_refresh/daily/run.sh`` on the Mac, and ``run.ps1`` for the legacy Windows task).

This guards against accidents, not against a determined agent. It stops a well-behaved run that follows an error message's
"run --accept-..." advice. It does not stop an agent that unsets the variable, edits ``EXPECTED_*`` or this file, edits the
generated JSON by hand, or merges with ``gh pr merge --admin``. The server-side control for that is a non-admin token for the
daily run and CODEOWNERS review, not this module.
"""
from __future__ import annotations

import os

UNATTENDED_ENV = "MGA_UNATTENDED"


def refuse_when_unattended(step: str) -> None:
    """Stop the run when it is the unattended daily one: accepting a changed upstream is a person's call, never a scheduled agent's."""
    if os.environ.get(UNATTENDED_ENV, "") not in ("", "0"):
        raise SystemExit(f"{step} is for a person to run, never the unattended daily refresh ({UNATTENDED_ENV} is set). Leave the PR open and say why.")

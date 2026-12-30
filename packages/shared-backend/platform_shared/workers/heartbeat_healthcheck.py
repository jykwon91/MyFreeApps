"""Container healthcheck command for a worker that writes a heartbeat file.

The check is a shell one-liner, not ``python -m ...``: a healthcheck that
starts an interpreter every interval costs a core's worth of CPU per launch
on a small host, for a verdict that is only the age of one file. It uses
``stat`` and ``date`` (coreutils in the python slim images; busybox in
alpine), so the image needs no extra package and the probe cannot fail for
reasons unrelated to the worker.
"""
from __future__ import annotations

import shlex
from pathlib import PurePosixPath


def heartbeat_healthcheck_test(path: str, max_age_seconds: int) -> list[str]:
    """The compose ``healthcheck.test`` for a worker's heartbeat file.

    Healthy (exit 0) when ``path`` exists and was modified at most
    ``max_age_seconds`` ago; unhealthy when the worker never started, crashed,
    hung, or is failing every tick (a failed tick never advances the
    heartbeat). ``stat`` failing on a missing file short-circuits the ``&&``.
    """
    if not PurePosixPath(path).is_absolute():
        raise ValueError(f"heartbeat path must be absolute, got {path!r}")
    if isinstance(max_age_seconds, bool) or not isinstance(max_age_seconds, int) or max_age_seconds < 1:
        raise ValueError(f"heartbeat max age must be a positive whole number of seconds, got {max_age_seconds!r}")
    command = (
        f"m=$(stat -c %Y {shlex.quote(path)}) && "
        f"[ $(( $(date +%s) - m )) -le {max_age_seconds} ]"
    )
    return ["CMD-SHELL", command]

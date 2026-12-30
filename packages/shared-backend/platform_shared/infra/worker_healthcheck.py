"""Validate + normalize an app.yaml worker ``healthcheck`` at render time.

A malformed healthcheck would otherwise render into docker-compose.yml and
only fail on the VPS (compose rejects it, or the deploy waits forever on a
check that can never pass).

Shape::

    healthcheck:
      heartbeat_path: /tmp/x-heartbeat   # required, absolute: the file the worker touches
      heartbeat_max_age_seconds: 180     # required, positive int: stale after this long
      interval: 15s       # optional, duration string
      timeout: 5s         # optional, duration string
      start_period: 60s   # optional, duration string
      retries: 3          # optional, positive int

The rendered ``test`` is a shell age check on the heartbeat file (see
:func:`platform_shared.workers.heartbeat_healthcheck.heartbeat_healthcheck_test`);
a worker cannot declare its own command, so no healthcheck starts a Python
interpreter. The app keeps its path and max age in a constants module too (its
worker writes the file, and the API reads the age); a test in each app asserts
the two agree (``platform_shared.testing.worker_healthcheck_wiring``).
"""
from __future__ import annotations

from typing import Any

from platform_shared.infra.compose_duration import is_compose_duration
from platform_shared.workers.heartbeat_healthcheck import heartbeat_healthcheck_test

_DURATION_KEYS = ("interval", "timeout", "start_period")
_DEFAULTS: dict[str, Any] = {
    "interval": "15s",
    "timeout": "5s",
    "start_period": "60s",
    "retries": 3,
}
_HEARTBEAT_KEYS = ("heartbeat_path", "heartbeat_max_age_seconds")
_ALLOWED_KEYS = {*_HEARTBEAT_KEYS, "retries", *_DURATION_KEYS}


def normalize_worker_healthcheck(worker_name: str, raw: object) -> dict[str, Any]:
    """Return the healthcheck with defaults filled in, or raise ValueError."""
    where = f"worker {worker_name!r} healthcheck"
    if not isinstance(raw, dict):
        raise ValueError(f"{where} must be a mapping with `heartbeat_path` and `heartbeat_max_age_seconds`, got {type(raw).__name__}")
    unknown = set(raw) - _ALLOWED_KEYS
    if unknown:
        raise ValueError(f"{where} has unknown keys {sorted(unknown)}; allowed: {sorted(_ALLOWED_KEYS)}")

    missing = [key for key in _HEARTBEAT_KEYS if key not in raw]
    if missing:
        raise ValueError(f"{where} needs {' and '.join(_HEARTBEAT_KEYS)}; missing {missing}")
    path = raw["heartbeat_path"]
    if not isinstance(path, str):
        raise ValueError(f"{where} `heartbeat_path` must be an absolute path string, got {path!r}")
    try:
        test = heartbeat_healthcheck_test(path, raw["heartbeat_max_age_seconds"])
    except ValueError as exc:
        raise ValueError(f"{where}: {exc}") from exc

    normalized: dict[str, Any] = {**_DEFAULTS, **raw, "test": test}
    for key in _DURATION_KEYS:
        value = normalized[key]
        if not is_compose_duration(value):
            raise ValueError(f"{where} `{key}` must be a duration like '15s', got {value!r}")
    retries = normalized["retries"]
    if not isinstance(retries, int) or isinstance(retries, bool) or retries < 1:
        raise ValueError(f"{where} `retries` must be a positive integer, got {retries!r}")
    return normalized

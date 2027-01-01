"""Render-time validation of app.yaml worker healthchecks."""
from __future__ import annotations

import pytest

from platform_shared.infra.worker_healthcheck import normalize_worker_healthcheck
from platform_shared.workers.heartbeat_healthcheck import heartbeat_healthcheck_test

_HEARTBEAT = {"heartbeat_path": "/tmp/w-heartbeat", "heartbeat_max_age_seconds": 180}


def test_minimal_healthcheck_gets_defaults_and_a_shell_test() -> None:
    assert normalize_worker_healthcheck("w", _HEARTBEAT) == {
        **_HEARTBEAT,
        "test": heartbeat_healthcheck_test("/tmp/w-heartbeat", 180),
        "interval": "15s",
        "timeout": "5s",
        "start_period": "60s",
        "retries": 3,
    }


def test_explicit_timings_are_kept() -> None:
    hc = normalize_worker_healthcheck(
        "w", {**_HEARTBEAT, "interval": "30s", "timeout": "2s", "start_period": "2m", "retries": 5},
    )
    assert (hc["interval"], hc["timeout"], hc["start_period"], hc["retries"]) == ("30s", "2s", "2m", 5)


@pytest.mark.parametrize(
    "raw",
    [
        ["CMD", "python", "-m", "x"],  # not a mapping
        {},
        {"heartbeat_path": "/tmp/hb"},  # no max age
        {"heartbeat_max_age_seconds": 180},  # no path
        {**_HEARTBEAT, "test": ["CMD", "python", "-m", "x"]},  # a worker cannot bring its own command
        {**_HEARTBEAT, "heartbeat_path": "hb"},
        {**_HEARTBEAT, "heartbeat_path": 5},
        {**_HEARTBEAT, "heartbeat_max_age_seconds": 0},
        {**_HEARTBEAT, "heartbeat_max_age_seconds": "180"},
        {**_HEARTBEAT, "interval": 15},
        {**_HEARTBEAT, "timeout": "five"},
        {**_HEARTBEAT, "retries": 0},
        {**_HEARTBEAT, "retries": True},
        {**_HEARTBEAT, "retries": "3"},
        {**_HEARTBEAT, "start_perod": "60s"},  # typo'd key
    ],
)
def test_malformed_healthcheck_is_rejected(raw: object) -> None:
    with pytest.raises(ValueError, match="worker 'w' healthcheck"):
        normalize_worker_healthcheck("w", raw)

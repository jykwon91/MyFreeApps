"""Test helper: an app's worker healthcheck watches the file its worker writes.

The worker writes its heartbeat at ``HEARTBEAT_PATH`` and the container
healthcheck (rendered from ``app.yaml``) reads the same file with the same
maximum age. They are two copies of one fact, so each app's test compares them.
"""
from __future__ import annotations

from pathlib import Path
from types import ModuleType

import yaml

from platform_shared.infra.worker_healthcheck import normalize_worker_healthcheck


def assert_worker_healthcheck_matches_constants(
    app_yaml: Path, worker_name: str, constants: ModuleType,
) -> None:
    """Fail unless ``worker_name``'s app.yaml healthcheck matches the ``HEARTBEAT_PATH``
    and ``HEARTBEAT_MAX_AGE_SECONDS`` of the module ``constants`` its code reads."""
    heartbeat_path: Path = constants.HEARTBEAT_PATH
    max_age_seconds: float = constants.HEARTBEAT_MAX_AGE_SECONDS
    workers = {w["name"]: w for w in yaml.safe_load(app_yaml.read_text())["workers"]}
    declared = normalize_worker_healthcheck(worker_name, workers[worker_name]["healthcheck"])
    assert declared["heartbeat_path"] == str(heartbeat_path), (
        f"{app_yaml}: worker {worker_name!r} watches {declared['heartbeat_path']} but its code "
        f"writes {heartbeat_path}"
    )
    assert declared["heartbeat_max_age_seconds"] == max_age_seconds, (
        f"{app_yaml}: worker {worker_name!r} allows a heartbeat {declared['heartbeat_max_age_seconds']}s old "
        f"but its code says {max_age_seconds}s"
    )

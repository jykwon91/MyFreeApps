"""Each worker's container healthcheck (app.yaml) watches the heartbeat its code writes."""
from pathlib import Path

from platform_shared.testing.worker_healthcheck_wiring import assert_worker_healthcheck_matches_constants

from app.core import discovery_scheduler_constants, resume_worker_constants

_APP_YAML = Path(__file__).resolve().parents[2] / "app.yaml"


def test_resume_parser_healthcheck_watches_its_heartbeat() -> None:
    assert_worker_healthcheck_matches_constants(_APP_YAML, "resume-parser", resume_worker_constants)


def test_scheduler_healthcheck_watches_its_heartbeat() -> None:
    assert_worker_healthcheck_matches_constants(_APP_YAML, "scheduler", discovery_scheduler_constants)

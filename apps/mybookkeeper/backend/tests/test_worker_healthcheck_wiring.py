"""Each worker's container healthcheck (app.yaml) watches the heartbeat its code writes."""
from pathlib import Path

from platform_shared.testing.worker_healthcheck_wiring import assert_worker_healthcheck_matches_constants

from app.core import scheduler_worker_constants, upload_processor_constants

_APP_YAML = Path(__file__).resolve().parents[2] / "app.yaml"


def test_scheduler_healthcheck_watches_its_heartbeat() -> None:
    assert_worker_healthcheck_matches_constants(_APP_YAML, "scheduler", scheduler_worker_constants)


def test_upload_processor_healthcheck_watches_its_heartbeat() -> None:
    assert_worker_healthcheck_matches_constants(_APP_YAML, "upload-processor", upload_processor_constants)

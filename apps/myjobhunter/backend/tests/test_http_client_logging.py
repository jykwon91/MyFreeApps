"""httpx must not log request URLs: the JSearch URL carries the user's search query."""
from __future__ import annotations

import importlib
import logging
from collections.abc import Iterator
from unittest.mock import patch

import httpx
import pytest

import app.main
from platform_shared.core.http_client_logging import quiet_http_client_loggers
from app.services.discovery.sources.jsearch import search
from app.workers import discovery_scheduler_worker
from tests.http_support import client_with_handler
from tests.jsearch_support import ok_envelope, realistic_job


@pytest.fixture
def restore_http_logger_levels() -> Iterator[None]:
    names = ("httpx", "httpcore")
    saved = {n: logging.getLogger(n).level for n in names}
    yield
    for n, level in saved.items():
        logging.getLogger(n).setLevel(level)


@pytest.mark.asyncio
async def test_jsearch_search_leaves_no_query_text_in_any_log_record(
    caplog: pytest.LogCaptureFixture, restore_http_logger_levels: None
) -> None:
    quiet_http_client_loggers()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=ok_envelope([realistic_job()]))

    with patch.object(httpx, "AsyncClient", lambda *a, **kw: client_with_handler(handler)), caplog.at_level(
        logging.DEBUG
    ):
        await search(query="oncology nurse jane doe", api_key="test-key")

    everything = " ".join(r.getMessage() for r in caplog.records)
    assert "oncology" not in everything
    assert "jane" not in everything


def test_http_client_loggers_still_report_warnings(restore_http_logger_levels: None) -> None:
    quiet_http_client_loggers()

    assert logging.getLogger("httpx").getEffectiveLevel() == logging.WARNING
    assert logging.getLogger("httpcore").getEffectiveLevel() == logging.WARNING


def test_scheduler_worker_quiets_http_logs_before_running(restore_http_logger_levels: None) -> None:
    logging.getLogger("httpx").setLevel(logging.NOTSET)
    seen: list[int] = []

    with patch.object(
        discovery_scheduler_worker, "run_worker", lambda main: seen.append(logging.getLogger("httpx").level)
    ):
        discovery_scheduler_worker.run()

    assert seen == [logging.WARNING]


def test_api_process_quiets_http_logs_at_import(restore_http_logger_levels: None) -> None:
    logging.getLogger("httpx").setLevel(logging.NOTSET)
    importlib.reload(app.main)

    assert logging.getLogger("httpx").level == logging.WARNING

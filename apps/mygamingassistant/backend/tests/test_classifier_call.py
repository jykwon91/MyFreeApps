"""Every classifier's Anthropic call is async and bounded by the chapter's claim lease."""
from __future__ import annotations

import asyncio
import json
import threading
from datetime import timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Iterator
from unittest.mock import patch

import pytest
from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client

from app.core.classifier_call_limits import (
    CLASSIFIER_CALL_MAX_RETRIES,
    CLASSIFIER_CALL_TIMEOUT_SECONDS,
)
from app.core.ingestion_ledger_constants import CLAIM_LEASE
from app.services.classification.classifier_call import create_classifier_message
from app.services.classification.throw_timing_classifier import (
    classify_throw_timing_from_frames,
)

_SERVER_DELAY_SECONDS = 0.6
_HEARTBEAT_EVERY_SECONDS = 0.05
_SDK_MAX_BACKOFF_SECONDS = 8.0
_FAKE_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


class _SlowMessagesHandler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:  # noqa: N802 - http.server's name
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        threading.Event().wait(_SERVER_DELAY_SECONDS)
        body = json.dumps(
            {
                "id": "msg_1",
                "type": "message",
                "role": "assistant",
                "model": "claude-haiku-4-5-20251001",
                "content": [{"type": "text", "text": "{}"}],
                "stop_reason": "end_turn",
                "stop_sequence": None,
                "usage": {"input_tokens": 1, "output_tokens": 1},
            }
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args: object) -> None:
        return


@pytest.fixture
def slow_anthropic_url() -> Iterator[str]:
    server = HTTPServer(("127.0.0.1", 0), _SlowMessagesHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
    server.server_close()
    thread.join()


def test_worst_case_call_stays_well_inside_the_claim_lease() -> None:
    worst_case = timedelta(
        seconds=(CLASSIFIER_CALL_MAX_RETRIES + 1) * CLASSIFIER_CALL_TIMEOUT_SECONDS
        + CLASSIFIER_CALL_MAX_RETRIES * _SDK_MAX_BACKOFF_SECONDS
    )
    assert worst_case < CLAIM_LEASE / 2


async def test_the_client_is_built_with_the_bounded_limits() -> None:
    with patch(CLASSIFIER_CALL_PATCH) as client_cls:
        client_cls.return_value = async_anthropic_client()
        await create_classifier_message(
            api_key="sk-test", model="m", max_tokens=10, system_prompt="s", user_content=[]
        )
    _, kwargs = client_cls.call_args
    assert kwargs["timeout"] == CLASSIFIER_CALL_TIMEOUT_SECONDS
    assert kwargs["max_retries"] == CLASSIFIER_CALL_MAX_RETRIES


async def test_a_slow_answer_does_not_block_the_event_loop(
    slow_anthropic_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The sync heartbeat task shares this loop: it must keep ticking while a call is in flight."""
    monkeypatch.setenv("ANTHROPIC_BASE_URL", slow_anthropic_url)
    ticks = 0

    async def heartbeat() -> None:
        nonlocal ticks
        while True:
            await asyncio.sleep(_HEARTBEAT_EVERY_SECONDS)
            ticks += 1

    task = asyncio.create_task(heartbeat())
    try:
        with patch("app.services.classification.throw_timing_classifier.settings") as settings:
            settings.anthropic_api_key = "sk-test"
            settings.claude_classifier_model = "claude-haiku-4-5-20251001"
            await classify_throw_timing_from_frames(
                frames=[_FAKE_PNG], frame_timestamps=[1.0], chapter_title="x", chapter_duration=10.0
            )
    finally:
        task.cancel()

    assert ticks >= (_SERVER_DELAY_SECONDS / _HEARTBEAT_EVERY_SECONDS) / 2

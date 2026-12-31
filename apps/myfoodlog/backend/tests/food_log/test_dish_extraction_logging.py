"""A transcript, a place name and the model's output never reach a log record, at any level."""
from __future__ import annotations

import logging

import httpx2
import pytest
from extraction_support import reply_with
from food_log_support import SignedIn
from platform_shared.testing.fake_anthropic import FakeAnthropic, api_error, message_response
from httpx import AsyncClient

TRANSCRIPT_MARKER = "TRANSCRIPTSECRET9137"
PLACE_MARKER = "PLACESECRET4821"
OUTPUT_MARKER = "OUTPUTSECRET5520"
_SECRETS = (TRANSCRIPT_MARKER, PLACE_MARKER, OUTPUT_MARKER)


async def _extract(http: AsyncClient, who: SignedIn) -> httpx2.Response:
    return await http.post(
        "/visits/extract-dishes",
        json={"transcript": f"I ate the {TRANSCRIPT_MARKER} special", "place_name": PLACE_MARKER},
        headers=who.headers,
    )


def _assert_clean(caplog: pytest.LogCaptureFixture) -> None:
    assert caplog.records, "the call logged nothing at all, so this test proves nothing"
    for secret in _SECRETS:
        assert secret not in caplog.text
        assert all(secret not in str(record.__dict__) for record in caplog.records)


async def test_a_successful_call_logs_counts_and_no_content(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    claude.reply = reply_with(
        {"dishes": [{"name": f"{OUTPUT_MARKER} soup", "reaction": "loved", "order_again": True}], "would_return": None, "notes": OUTPUT_MARKER}
    )

    response = await _extract(http, owner)

    assert response.status_code == 200
    assert OUTPUT_MARKER in response.text
    assert "dishes=1 input_tokens=50 output_tokens=20" in caplog.text
    _assert_clean(caplog)


@pytest.mark.parametrize(
    "answer",
    [
        message_response(f"not json, {OUTPUT_MARKER}"),
        message_response(f'{{"dishes": "{OUTPUT_MARKER}"}}'),
        api_error(529, "overloaded_error"),
        api_error(400, "invalid_request_error"),
    ],
    ids=["prose", "wrong-shape", "overloaded", "request-refused"],
)
async def test_a_failed_call_logs_codes_and_no_content(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, caplog: pytest.LogCaptureFixture, answer: httpx2.Response,
) -> None:
    caplog.set_level(logging.DEBUG)
    claude.reply = lambda _body: answer

    response = await _extract(http, owner)

    assert response.status_code == 503
    assert "dish extraction failed" in caplog.text
    _assert_clean(caplog)

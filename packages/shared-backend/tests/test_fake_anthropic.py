"""The shared fake Anthropic API, and the guarantee that a real ExtractionService call never logs its request body."""
from __future__ import annotations

import logging

import pytest
from platform_shared.extraction import ExtractionNotConfiguredError, ExtractionService, ResearchService
from platform_shared.extraction.errors import ExtractionError
from platform_shared.testing.fake_anthropic import FakeAnthropic, api_error, message_response, use_fake_anthropic

SECRET = "SPOKEN-REVIEW-SECRET-7731"


@pytest.fixture()
def fake(monkeypatch: pytest.MonkeyPatch) -> FakeAnthropic:
    fake = FakeAnthropic(model="claude-test")
    use_fake_anthropic(monkeypatch, fake)
    return fake


def _service() -> ExtractionService:
    return ExtractionService(api_key="test-key-not-real", model="claude-test", timeout_seconds=5.0)


async def test_the_real_sdk_and_service_talk_to_the_fake(fake: FakeAnthropic) -> None:
    fake.reply = lambda _body: message_response('{"ok": true}', model="claude-test")

    response = await _service().extract_text("be brief", "hello", max_retries=0)

    assert response.data == {"ok": True}
    assert (response.input_tokens, response.output_tokens) == (50, 20)
    assert fake.system_prompt() == "be brief"
    assert fake.user_text() == "Document:\nhello"


async def test_an_error_status_reaches_the_service_as_a_classified_error(fake: FakeAnthropic) -> None:
    fake.reply = lambda _body: api_error(529, "overloaded_error")

    with pytest.raises(ExtractionError) as raised:
        await _service().extract_text("p", "t", max_retries=0)

    assert (raised.value.error_type, raised.value.status, raised.value.is_transient) == ("overloaded_error", 529, True)


async def test_the_default_reply_is_an_empty_object(fake: FakeAnthropic) -> None:
    assert (await _service().extract_text("p", "t", max_retries=0)).data == {}
    assert len(fake.requests) == 1


async def test_a_call_logs_no_request_body_even_at_debug(fake: FakeAnthropic, caplog: pytest.LogCaptureFixture) -> None:
    logging.getLogger("anthropic").setLevel(logging.DEBUG)
    caplog.set_level(logging.DEBUG)
    fake.reply = lambda _body: message_response("{}", model="claude-test")

    await _service().extract_text(f"system {SECRET}", f"user {SECRET}", max_retries=0)

    assert fake.requests
    assert caplog.records
    assert SECRET not in caplog.text
    assert logging.getLogger("anthropic").level == logging.WARNING


def test_research_service_pins_the_logger_too(monkeypatch: pytest.MonkeyPatch) -> None:
    logging.getLogger("anthropic").setLevel(logging.DEBUG)

    ResearchService(api_key="test-key-not-real", model="claude-test")._get_client()

    assert logging.getLogger("anthropic").level == logging.WARNING


async def test_a_missing_key_never_reaches_the_fake(fake: FakeAnthropic) -> None:
    with pytest.raises(ExtractionNotConfiguredError):
        await ExtractionService(api_key="", model="claude-test").extract_text("p", "t")
    assert fake.requests == []

"""``BodySizeCapMiddleware`` caps one path's body and reads ``Content-Length`` strictly."""
from __future__ import annotations

import pytest
from starlette.types import Message, Receive, Scope, Send

from app.core.body_size_cap import BodySizeCapMiddleware

PATH = "/capped"
MAX_BYTES = 10
DETAIL = "too_big"


class _Recorder:
    def __init__(self) -> None:
        self.reached = False
        self.body = b""

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        self.reached = True
        message = await receive()
        self.body = message["body"]


def _scope(path: str = PATH, content_length: bytes | None = None) -> Scope:
    headers = [] if content_length is None else [(b"content-length", content_length)]
    return {"type": "http", "path": path, "root_path": "", "headers": headers}


def _receive(*chunks: bytes) -> Receive:
    messages: list[Message] = [
        {"type": "http.request", "body": chunk, "more_body": index < len(chunks) - 1}
        for index, chunk in enumerate(chunks)
    ]

    async def receive() -> Message:
        return messages.pop(0) if messages else {"type": "http.disconnect"}

    return receive


async def _call(scope: Scope, receive: Receive) -> tuple[_Recorder, list[Message]]:
    inner = _Recorder()
    sent: list[Message] = []

    async def send(message: Message) -> None:
        sent.append(message)

    await BodySizeCapMiddleware(inner, path=PATH, max_bytes=MAX_BYTES, detail=DETAIL)(scope, receive, send)
    return inner, sent


def _status(sent: list[Message]) -> int:
    return next(message["status"] for message in sent if message["type"] == "http.response.start")


@pytest.mark.asyncio
async def test_a_body_within_the_cap_reaches_the_app_whole() -> None:
    inner, _ = await _call(_scope(content_length=b"8"), _receive(b"1234", b"5678"))
    assert inner.reached and inner.body == b"12345678"


@pytest.mark.asyncio
async def test_a_declared_length_over_the_cap_is_413_without_reading() -> None:
    inner, sent = await _call(_scope(content_length=b"11"), _receive(b"x"))
    assert not inner.reached and _status(sent) == 413


@pytest.mark.asyncio
async def test_chunks_over_the_cap_are_413_whatever_the_header_says() -> None:
    inner, sent = await _call(_scope(content_length=b"5"), _receive(b"123456", b"789012"))
    assert not inner.reached and _status(sent) == 413


@pytest.mark.asyncio
@pytest.mark.parametrize("header", [b" 99", b"+99", b"-1", b"9 9", b"abc"])
async def test_a_content_length_that_is_not_plain_digits_is_not_trusted(header: bytes) -> None:
    """A declared 99 would be 413; unparsable headers fall back to counting the bytes (here 3, within the cap)."""
    inner, _ = await _call(_scope(content_length=header), _receive(b"abc"))
    assert inner.reached and inner.body == b"abc"


@pytest.mark.asyncio
async def test_other_paths_pass_through_unread() -> None:
    inner, _ = await _call(_scope(path="/other", content_length=b"999"), _receive(b"x" * 20))
    assert inner.reached

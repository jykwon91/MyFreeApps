"""``read_request_body`` and ``replayed_receive``: read a whole body up to a cap, then hand on what was read."""
from __future__ import annotations

import pytest
from starlette.types import Message

from platform_shared.core.client_disconnected_early import ClientDisconnectedEarly
from platform_shared.core.read_request_body import read_request_body
from platform_shared.core.replayed_receive import replayed_receive
from platform_shared.core.request_body_too_large import RequestBodyTooLarge


def _receive(*messages: Message):
    inbound = list(messages)

    async def receive() -> Message:
        return inbound.pop(0)

    return receive


def _chunk(body: bytes, *, more: bool) -> Message:
    return {"type": "http.request", "body": body, "more_body": more}


async def test_the_chunks_are_joined() -> None:
    receive = _receive(_chunk(b"ab", more=True), _chunk(b"", more=True), _chunk(b"cd", more=False))

    assert await read_request_body(receive, max_bytes=10) == b"abcd"


async def test_an_empty_body_is_empty_bytes() -> None:
    assert await read_request_body(_receive(_chunk(b"", more=False)), max_bytes=10) == b""


async def test_a_body_exactly_at_the_cap_is_read() -> None:
    assert await read_request_body(_receive(_chunk(b"x" * 10, more=False)), max_bytes=10) == b"x" * 10


async def test_a_body_over_the_cap_stops_the_read() -> None:
    receive = _receive(_chunk(b"x" * 6, more=True), _chunk(b"x" * 5, more=True))

    with pytest.raises(RequestBodyTooLarge):
        await read_request_body(receive, max_bytes=10)


async def test_a_disconnect_carries_what_arrived_so_it_can_be_replayed() -> None:
    first, gone = _chunk(b"ab", more=True), {"type": "http.disconnect"}

    with pytest.raises(ClientDisconnectedEarly) as caught:
        await read_request_body(_receive(first, gone), max_bytes=10)

    assert caught.value.messages == [first, gone]


async def test_a_replay_gives_its_messages_then_defers_to_the_server() -> None:
    later: Message = {"type": "http.disconnect"}
    replay = replayed_receive([_chunk(b"ab", more=False)], _receive(later))

    assert await replay() == _chunk(b"ab", more=False)
    assert await replay() == later

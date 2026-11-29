"""``JsonBodySurrogateMiddleware``: a JSON body is cleaned before it is parsed; nothing else is touched."""
from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from starlette.types import Message, Receive, Scope, Send

from platform_shared.core import json_body_surrogate_middleware
from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES, JSON_BODY_THREAD_THRESHOLD_BYTES
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.core.request_audit_middleware import RequestAuditMiddleware

BS = chr(92)
FFFD = chr(0xFFFD)
LONE_HIGH = chr(0xD800)
JSON_HEADERS = [(b"content-type", b"application/json")]


class _Probe:
    """An ASGI app that records the scope and every message it is given, then answers 200."""

    def __init__(self, *, read_again: bool = False) -> None:
        self.scope: Scope | None = None
        self.received: list[Message] = []
        self.after_body: Message | None = None
        self._read_again = read_again

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        self.scope = scope
        while True:
            message = await receive()
            self.received.append(message)
            if message["type"] != "http.request" or not message.get("more_body", False):
                break
        if self._read_again and self.received[-1]["type"] == "http.request":
            self.after_body = await receive()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    @property
    def body(self) -> bytes:
        return b"".join(m.get("body", b"") for m in self.received if m["type"] == "http.request")


async def _call(
    app: Any,
    headers: list[tuple[bytes, bytes]],
    chunks: list[bytes],
    *,
    then_disconnect: bool = True,
    scope: Scope | None = None,
) -> list[Message]:
    """Drive ``app`` with one request made of ``chunks`` (in ``scope``, if given); returns what it sent back."""
    inbound: list[Message] = [
        {"type": "http.request", "body": chunk, "more_body": index < len(chunks) - 1}
        for index, chunk in enumerate(chunks)
    ]
    if then_disconnect:
        inbound.append({"type": "http.disconnect"})
    sent: list[Message] = []

    async def receive() -> Message:
        return inbound.pop(0)

    async def send(message: Message) -> None:
        sent.append(message)

    if scope is None:
        scope = {"type": "http", "method": "POST", "path": "/", "headers": headers, "query_string": b""}
    await app(scope, receive, send)
    return sent


def _status(sent: list[Message]) -> int:
    return next(m["status"] for m in sent if m["type"] == "http.response.start")


async def test_a_json_body_reaches_the_app_cleaned_as_one_message() -> None:
    probe = _Probe()
    body = json.dumps({"a": f"x{LONE_HIGH}y"}).encode()

    await _call(JsonBodySurrogateMiddleware(probe), JSON_HEADERS, [body])

    assert [(m["type"], m["more_body"]) for m in probe.received] == [("http.request", False)]
    assert json.loads(probe.body) == {"a": f"x{FFFD}y"}


async def test_an_escape_split_across_chunks_is_still_found() -> None:
    probe = _Probe()
    whole = json.dumps({"a": f"x{LONE_HIGH}y"}).encode()
    cut = whole.index(b"ud800") + 2
    chunks = [whole[:cut], whole[cut:]]

    await _call(JsonBodySurrogateMiddleware(probe), JSON_HEADERS, chunks)

    assert json.loads(probe.body) == {"a": f"x{FFFD}y"}
    assert [m.get("more_body") for m in probe.received] == [False]


@pytest.mark.parametrize(
    "content_type",
    [b"application/json", b"application/json; charset=utf-8", b"Application/JSON", b"application/vnd.api+json", b"application/merge-patch+json"],
)
async def test_every_content_type_fastapi_parses_as_json_is_cleaned(content_type: bytes) -> None:
    probe = _Probe()

    await _call(JsonBodySurrogateMiddleware(probe), [(b"content-type", content_type)], [json.dumps(LONE_HIGH).encode()])

    assert json.loads(probe.body) == FFFD


@pytest.mark.parametrize(
    "content_type",
    [
        b"multipart/form-data; boundary=xyz",
        b"application/octet-stream",
        b"application/x-www-form-urlencoded",
        b"application/jsonl",
        b"application/json-seq",
        b"text/plain",
        b"text/json",
        b"image/png",
    ],
)
async def test_any_other_body_passes_through_untouched_and_unbuffered(content_type: bytes) -> None:
    probe = _Probe()
    chunks = [json.dumps(LONE_HIGH).encode(), b"\xed\xa0\x80", b"more"]

    await _call(JsonBodySurrogateMiddleware(probe), [(b"content-type", content_type)], chunks)

    assert [m.get("body") for m in probe.received] == chunks
    assert [m.get("more_body") for m in probe.received] == [True, True, False]


async def test_a_body_with_no_content_type_is_left_alone_when_fastapi_is_strict() -> None:
    probe = _Probe()
    body = json.dumps(LONE_HIGH).encode()

    await _call(JsonBodySurrogateMiddleware(probe), [], [body])

    assert probe.body == body


async def test_a_body_with_no_content_type_is_cleaned_when_fastapi_is_not_strict() -> None:
    probe = _Probe()

    await _call(JsonBodySurrogateMiddleware(probe, strict_content_type=False), [], [json.dumps(LONE_HIGH).encode()])

    assert json.loads(probe.body) == FFFD


async def test_a_non_json_body_is_left_alone_even_when_fastapi_is_not_strict() -> None:
    probe = _Probe()
    body = json.dumps(LONE_HIGH).encode()

    await _call(JsonBodySurrogateMiddleware(probe, strict_content_type=False), [(b"content-type", b"text/plain")], [body])

    assert probe.body == body


async def test_content_length_stays_true_when_the_body_keeps_its_length() -> None:
    probe = _Probe()
    body = json.dumps({"a": LONE_HIGH}).encode()
    headers = [*JSON_HEADERS, (b"content-length", str(len(body)).encode())]

    await _call(JsonBodySurrogateMiddleware(probe), headers, [body])

    assert probe.scope is not None
    assert dict(probe.scope["headers"])[b"content-length"] == str(len(probe.body)).encode()
    assert len(probe.body) == len(body)


async def test_content_length_is_corrected_when_a_utf_16_body_is_returned_as_utf_8() -> None:
    probe = _Probe()
    body = json.dumps({"a": LONE_HIGH}).encode("utf-16")
    headers = [*JSON_HEADERS, (b"content-length", str(len(body)).encode())]

    await _call(JsonBodySurrogateMiddleware(probe), headers, [body])

    assert probe.scope is not None
    assert json.loads(probe.body) == {"a": FFFD}
    assert dict(probe.scope["headers"])[b"content-length"] == str(len(probe.body)).encode()


async def test_a_declared_length_over_the_cap_is_a_413_and_the_app_never_runs() -> None:
    probe = _Probe()
    headers = [*JSON_HEADERS, (b"content-length", b"11")]

    sent = await _call(JsonBodySurrogateMiddleware(probe, max_body_bytes=10), headers, [b"x" * 11])

    assert _status(sent) == 413
    assert json.loads(next(m["body"] for m in sent if m["type"] == "http.response.body")) == {"detail": "Request body too large"}
    assert probe.scope is None


async def test_a_streamed_body_over_the_cap_is_a_413_without_reading_the_rest() -> None:
    probe = _Probe()

    sent = await _call(JsonBodySurrogateMiddleware(probe, max_body_bytes=10), JSON_HEADERS, [b"x" * 6, b"x" * 6, b"x" * 6])

    assert _status(sent) == 413
    assert probe.scope is None


async def test_a_body_exactly_at_the_cap_is_accepted() -> None:
    probe = _Probe()

    sent = await _call(JsonBodySurrogateMiddleware(probe, max_body_bytes=10), JSON_HEADERS, [b"x" * 10])

    assert _status(sent) == 200
    assert probe.body == b"x" * 10


async def test_a_disconnect_while_the_body_is_read_reaches_the_app() -> None:
    probe = _Probe()
    inbound: list[Message] = [
        {"type": "http.request", "body": b'{"a":', "more_body": True},
        {"type": "http.disconnect"},
    ]

    async def receive() -> Message:
        return inbound.pop(0)

    async def send(message: Message) -> None:
        return None

    scope: Scope = {"type": "http", "method": "POST", "path": "/", "headers": JSON_HEADERS}
    await JsonBodySurrogateMiddleware(probe)(scope, receive, send)

    assert [m["type"] for m in probe.received] == ["http.request", "http.disconnect"]
    assert probe.body == b'{"a":'


async def test_a_disconnect_after_the_body_is_passed_on_from_the_server() -> None:
    probe = _Probe(read_again=True)

    await _call(JsonBodySurrogateMiddleware(probe), JSON_HEADERS, [b"{}"])

    assert probe.after_body == {"type": "http.disconnect"}


async def test_a_lifespan_scope_passes_straight_through() -> None:
    seen: list[str] = []

    async def app(scope: Scope, receive: Receive, send: Send) -> None:
        seen.append(scope["type"])

    async def receive() -> Message:
        return {"type": "lifespan.startup"}

    async def send(message: Message) -> None:
        return None

    await JsonBodySurrogateMiddleware(app)({"type": "lifespan"}, receive, send)

    assert seen == ["lifespan"]


# -- through FastAPI: what the parser, the validators and the 422 make of it ------------------------------------


class _Note(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=3)
    data: dict[str, Any] = Field(default_factory=dict)


class _NoNulls(BaseModel):
    """The reviewer's case: a ``mode="before"`` validator that puts the user's keys in its message."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = None

    @model_validator(mode="before")
    @classmethod
    def _no_explicit_nulls(cls, data: Any) -> Any:
        nulls = sorted(key for key, value in data.items() if value is None)
        if nulls:
            raise ValueError(f"Leave out a field rather than sending null: {', '.join(nulls)}")
        return data


class _Category(BaseModel):
    """Another: an unconstrained ``str`` that a validator quotes."""

    category: str

    @field_validator("category")
    @classmethod
    def _known(cls, value: str) -> str:
        raise ValueError(f"unknown category {value}")


def _app(*, installed: bool = True) -> FastAPI:
    app = FastAPI()
    if installed:
        app.add_middleware(JsonBodySurrogateMiddleware)

    @app.post("/notes")
    async def create_note(note: _Note) -> dict[str, Any]:
        return {"title": note.title, "data": note.data}

    @app.patch("/no-nulls")
    async def no_nulls(body: _NoNulls) -> dict[str, str | None]:
        return {"name": body.name}

    @app.post("/category")
    async def category(body: _Category) -> dict[str, str]:
        return {"category": body.category}

    return app


async def _send(app: FastAPI, method: str, path: str, content: bytes) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        return await client.request(method, path, content=content, headers={"content-type": "application/json"})


async def test_a_refused_body_with_a_surrogate_is_a_422_that_quotes_the_replacement() -> None:
    response = await _send(_app(), "POST", "/notes", json.dumps({"title": f"a{LONE_HIGH}bcdef"}).encode())

    assert response.status_code == 422
    assert response.json()["detail"][0]["input"] == f"a{FFFD}bcdef"


async def test_a_surrogate_in_an_unknown_field_name_is_a_422() -> None:
    response = await _send(_app(), "POST", "/notes", json.dumps({"title": "ok", f"n{LONE_HIGH}": 1}).encode())

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", f"n{FFFD}"]


async def test_a_validator_that_quotes_the_users_keys_is_a_422_not_a_500() -> None:
    response = await _send(_app(), "PATCH", "/no-nulls", json.dumps({f"x{LONE_HIGH}": None}).encode())

    assert response.status_code == 422
    assert response.json()["detail"][0]["msg"] == f"Value error, Leave out a field rather than sending null: x{FFFD}"


async def test_a_validator_that_quotes_an_unconstrained_string_is_a_422_not_a_500() -> None:
    response = await _send(_app(), "POST", "/category", json.dumps({"category": f"c{LONE_HIGH}"}).encode())

    assert response.status_code == 422
    assert response.json()["detail"][0]["msg"] == f"Value error, unknown category c{FFFD}"


async def test_a_surrogate_in_a_free_form_field_is_stored_as_the_replacement() -> None:
    body = json.dumps({"title": "ok", "data": {f"k{LONE_HIGH}": [f"v{LONE_HIGH}"]}}).encode()

    response = await _send(_app(), "POST", "/notes", body)

    assert response.status_code == 200
    assert response.json()["data"] == {f"k{FFFD}": [f"v{FFFD}"]}
    json.dumps(response.json()["data"], ensure_ascii=False).encode("utf-8")


async def test_raw_cesu_8_bytes_are_a_422_not_a_500() -> None:
    body = b'{"title": "a' + b"\xed\xa0\x80" + b'bcdef"}'

    response = await _send(_app(), "POST", "/notes", body)

    assert response.status_code == 422
    assert response.json()["detail"][0]["input"] == f"a{FFFD}bcdef"


async def test_text_that_only_looks_like_an_escape_is_kept() -> None:
    literal = BS + "ud800"
    body = json.dumps({"title": "ok", "data": {"k": literal}}).encode()

    response = await _send(_app(), "POST", "/notes", body)

    assert response.json()["data"] == {"k": literal}


async def test_a_real_character_written_as_an_escape_pair_is_kept() -> None:
    body = json.dumps({"title": "ok", "data": {"k": chr(0x1F600)}}).encode()
    assert BS.encode() + b"ud83d" + BS.encode() + b"ude00" in body

    response = await _send(_app(), "POST", "/notes", body)

    assert response.json()["data"] == {"k": chr(0x1F600)}


async def test_the_unprotected_app_still_fails_on_the_same_body() -> None:
    """Pins the bug, so the cases above can't pass for another reason."""
    app = _app(installed=False)
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        refused = await client.post(
            "/notes", content=json.dumps({"title": f"a{LONE_HIGH}bcdef"}).encode(), headers={"content-type": "application/json"},
        )
        quoted = await client.patch(
            "/no-nulls", content=json.dumps({f"x{LONE_HIGH}": None}).encode(), headers={"content-type": "application/json"},
        )

    assert refused.status_code == 500
    assert quoted.status_code == 500


# -- the scope is the outer middleware's own, not a copy ---------------------------------------------------------


@pytest.mark.parametrize("encoding", ["utf-8", "utf-16"])
async def test_the_app_is_handed_the_scope_it_was_given_not_a_copy(encoding: str) -> None:
    """Starlette's router writes ``route`` and ``path_params`` into the scope it gets; outer middleware reads them back."""
    probe = _Probe()
    body = json.dumps({"a": LONE_HIGH}).encode(encoding)
    headers = [*JSON_HEADERS, (b"content-length", str(len(body)).encode())]
    scope: Scope = {"type": "http", "method": "POST", "path": "/", "headers": headers, "query_string": b""}

    await _call(JsonBodySurrogateMiddleware(probe), headers, [body], scope=scope)

    assert probe.scope is scope


async def test_a_body_the_middleware_did_not_change_leaves_every_header_alone() -> None:
    probe = _Probe()
    headers = [(b"content-type", b"application/json; charset=utf-16"), (b"content-length", b"2")]
    snapshot = list(headers)

    await _call(JsonBodySurrogateMiddleware(probe), headers, [b"{}"])

    assert probe.scope is not None
    assert list(probe.scope["headers"]) == snapshot


async def test_a_transcoded_body_states_its_new_length_and_charset() -> None:
    probe = _Probe()
    body = json.dumps({"a": LONE_HIGH}).encode("utf-16")
    headers = [
        (b"content-type", b'Application/JSON; Charset="UTF-16"; boundary=x'),
        (b"content-length", str(len(body)).encode()),
        (b"x-other", b"kept"),
    ]

    await _call(JsonBodySurrogateMiddleware(probe), headers, [body])

    assert probe.scope is not None
    seen = dict(probe.scope["headers"])
    assert seen[b"content-length"] == str(len(probe.body)).encode()
    assert seen[b"content-type"] == b"Application/JSON; Charset=utf-8; boundary=x"
    assert seen[b"x-other"] == b"kept"
    assert json.loads(probe.body) == {"a": FFFD}


async def test_a_transcoded_body_of_unchanged_length_still_states_utf_8() -> None:
    probe = _Probe()
    text = '{"a": "\\ud800", "b": "' + "\u4e2d" * 26 + '"}'
    body = text.encode("utf-16")
    headers = [
        (b"content-type", b"application/json; charset=utf-16"),
        (b"content-length", str(len(body)).encode()),
    ]

    await _call(JsonBodySurrogateMiddleware(probe), headers, [body])

    assert len(probe.body) == len(body)
    assert probe.scope is not None
    assert dict(probe.scope["headers"])[b"content-type"] == b"application/json; charset=utf-8"
    assert json.loads(probe.body) == {"a": FFFD, "b": "\u4e2d" * 26}


def _route_app() -> FastAPI:
    app = FastAPI()

    @app.post("/items/{item_id}")
    async def create(item_id: str, note: _Note) -> dict[str, str]:
        return {"item": item_id}

    return app


@pytest.mark.parametrize("encoding", ["utf-8", "utf-16"])
async def test_an_outer_middleware_still_sees_the_route_the_router_matched(encoding: str) -> None:
    app = _route_app()
    app.add_middleware(JsonBodySurrogateMiddleware)
    seen: list[tuple[str | None, dict[str, str]]] = []

    async def outer(scope: Scope, receive: Receive, send: Send) -> None:
        await app(scope, receive, send)
        seen.append((getattr(scope.get("route"), "path", None), scope.get("path_params", {})))

    body = json.dumps({"title": "ok", "data": {"k": LONE_HIGH}}).encode(encoding)
    headers = [(b"content-type", f"application/json; charset={encoding}".encode()), (b"content-length", str(len(body)).encode())]

    sent = await _call(outer, headers, [body], scope={
        "type": "http", "method": "POST", "path": "/items/abc", "raw_path": b"/items/abc", "root_path": "",
        "headers": headers, "query_string": b"", "app": app,
    })

    assert _status(sent) == 200
    assert seen == [("/items/{item_id}", {"item_id": "abc"})]


def test_the_request_log_names_the_route_template_for_a_json_request(caplog: pytest.LogCaptureFixture) -> None:
    """With the middleware in front of the router, as an app installs it (innermost, behind CORS and the request log)."""
    app = _route_app()
    app.add_middleware(JsonBodySurrogateMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=["*"])
    app.add_middleware(RequestAuditMiddleware, secret_key="s" * 32)

    with caplog.at_level(logging.INFO, logger="platform_shared.core.request_audit_middleware"):
        response = TestClient(app).post("/items/secret-token", json={"title": "ok", "data": {"k": "v"}})

    assert response.status_code == 200
    assert "POST /items/{item_id} 200" in caplog.text
    assert "<unmatched route>" not in caplog.text
    assert "secret-token" not in caplog.text


# -- other ASGI scopes, size, threads, signatures -----------------------------------------------------------------


async def test_a_websocket_scope_passes_straight_through() -> None:
    seen: list[Scope] = []

    async def app(scope: Scope, receive: Receive, send: Send) -> None:
        seen.append(scope)

    async def receive() -> Message:
        raise AssertionError("a websocket is not read")

    async def send(message: Message) -> None:
        raise AssertionError("a websocket is not answered")

    scope: Scope = {"type": "websocket", "path": "/ws", "headers": JSON_HEADERS}
    await JsonBodySurrogateMiddleware(app)(scope, receive, send)

    assert seen == [scope]


async def test_the_default_cap_is_a_413_on_the_declared_length() -> None:
    probe = _Probe()
    headers = [*JSON_HEADERS, (b"content-length", str(JSON_BODY_MAX_BYTES + 1).encode())]

    sent = await _call(JsonBodySurrogateMiddleware(probe), headers, [b"{}"])

    assert _status(sent) == 413
    assert probe.scope is None


@pytest.mark.parametrize("declared", [b"abc", b"-5", b"1e9", b"", "\u0661\u0662".encode("utf-8")])
async def test_a_content_length_that_is_not_a_plain_number_does_not_decide_the_cap(declared: bytes) -> None:
    """The body that follows is still counted as it arrives."""
    probe = _Probe()
    headers = [*JSON_HEADERS, (b"content-length", declared)]

    sent = await _call(JsonBodySurrogateMiddleware(probe, max_body_bytes=10), headers, [b"x" * 11])

    assert _status(sent) == 413
    assert probe.scope is None


@pytest.mark.parametrize(
    ("size", "on_a_thread"),
    [(JSON_BODY_THREAD_THRESHOLD_BYTES, False), (JSON_BODY_THREAD_THRESHOLD_BYTES + 1, True)],
)
async def test_only_a_large_body_is_scanned_on_a_worker_thread(
    monkeypatch: pytest.MonkeyPatch, size: int, on_a_thread: bool,
) -> None:
    calls: list[int] = []
    real = json_body_surrogate_middleware.run_in_threadpool

    async def spy(function: Any, *args: Any) -> Any:
        calls.append(len(args[0]))
        return await real(function, *args)

    monkeypatch.setattr(json_body_surrogate_middleware, "run_in_threadpool", spy)
    probe = _Probe()
    padding = size - len(json.dumps({"a": LONE_HIGH, "p": ""}))
    body = json.dumps({"a": LONE_HIGH, "p": "x" * padding}).encode()
    assert len(body) == size

    await _call(JsonBodySurrogateMiddleware(probe), JSON_HEADERS, [body])

    assert json.loads(probe.body)["a"] == FFFD
    assert calls == ([size] if on_a_thread else [])


async def test_a_body_with_no_lone_surrogate_keeps_its_hash_whatever_the_case_of_its_escapes() -> None:
    """Webhook signatures (Plaid's) cover the exact bytes; a real pair, written either way, must not be touched."""
    pairs = [BS + "ud83d" + BS + "ude00", BS + "uD83D" + BS + "uDE00", BS + "ud83D" + BS + "uDe00"]
    body = ('{"m":"caf' + BS + "u00e9 " + " ".join(pairs) + " a" + BS + '/b","n":"' + BS * 2 + 'ud800"}').encode()
    probe = _Probe()

    await _call(JsonBodySurrogateMiddleware(probe), JSON_HEADERS, [body])

    assert hashlib.sha256(probe.body).hexdigest() == hashlib.sha256(body).hexdigest()

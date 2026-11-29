"""Pure ASGI middleware: no JSON request body reaches the app with a lone surrogate in it."""
from __future__ import annotations

from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from platform_shared.core.client_disconnected_early import ClientDisconnectedEarly
from platform_shared.core.declared_content_length import declared_content_length
from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES, JSON_BODY_THREAD_THRESHOLD_BYTES
from platform_shared.core.json_content_type import is_json_content_type
from platform_shared.core.read_request_body import read_request_body
from platform_shared.core.replace_json_body_surrogates import replace_json_body_surrogates
from platform_shared.core.replayed_receive import replayed_receive
from platform_shared.core.request_body_too_large import RequestBodyTooLarge
from platform_shared.core.restate_body_headers import restate_body_headers

_TOO_LARGE_DETAIL = "Request body too large"


class JsonBodySurrogateMiddleware:
    """Replaces lone surrogates in the body of a request FastAPI parses as JSON.

    JSON lets a client send one (``"\\ud800"``), and nothing downstream can
    encode it: pydantic's 422 quotes it, a validator that builds a message from
    it fails, and Postgres refuses it. Replacing it once, before the body is
    parsed, covers every route of every app. Add it with
    ``app.add_middleware(JsonBodySurrogateMiddleware)`` immediately before the
    CORS middleware, so it is the innermost: its 413 then carries CORS headers
    and an access-log line.

    Only a body whose ``Content-Type`` FastAPI parses as JSON is read: multipart
    forms, uploads and other types pass through untouched and unbuffered. A JSON
    body is buffered (FastAPI would do the same), refused with a 413 above
    ``max_body_bytes``, and handed on as one ``http.request`` message. A
    disconnect while it is read is passed on. A large body is scanned on a worker
    thread, which keeps escape scans off the event loop; the raw-byte pass runs in C
    and holds the GIL, so a 4 MiB body of raw surrogate bytes still stalls the loop
    for under 0.1 s, about what FastAPI's own ``json.loads`` of it costs.

    A body with no lone surrogate reaches the app byte for byte. One that has
    one reaches it rewritten, and that is what any verifier of the raw body
    (a webhook signature, say) sees too: its check fails, as it would for a
    tampered body, instead of the request ending in a 500.

    ``strict_content_type`` must match FastAPI's (on by default): when it is off,
    a body with no ``Content-Type`` is parsed as JSON too.
    """

    def __init__(
        self,
        app: ASGIApp,
        *,
        strict_content_type: bool = True,
        max_body_bytes: int = JSON_BODY_MAX_BYTES,
    ) -> None:
        self.app = app
        self._strict_content_type = strict_content_type
        self._max_body_bytes = max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not is_json_content_type(
            Headers(scope=scope).get("content-type"), strict=self._strict_content_type,
        ):
            await self.app(scope, receive, send)
            return

        declared = declared_content_length(scope)
        if declared is not None and declared > self._max_body_bytes:
            await self._too_large(scope, receive, send)
            return

        try:
            body = await read_request_body(receive, max_bytes=self._max_body_bytes)
        except RequestBodyTooLarge:
            await self._too_large(scope, receive, send)
            return
        except ClientDisconnectedEarly as gone:
            await self.app(scope, replayed_receive(gone.messages, receive), send)
            return

        fixed = await self._replace(body)
        if fixed != body:
            restate_body_headers(scope, length=len(fixed))
        whole: Message = {"type": "http.request", "body": fixed, "more_body": False}
        del body
        await self.app(scope, replayed_receive([whole], receive), send)

    @staticmethod
    async def _replace(body: bytes) -> bytes:
        if len(body) > JSON_BODY_THREAD_THRESHOLD_BYTES:
            return await run_in_threadpool(replace_json_body_surrogates, body)
        return replace_json_body_surrogates(body)

    @staticmethod
    async def _too_large(scope: Scope, receive: Receive, send: Send) -> None:
        await JSONResponse({"detail": _TOO_LARGE_DETAIL}, status_code=413)(scope, receive, send)


__all__ = ["JsonBodySurrogateMiddleware"]

"""Pure ASGI middleware: no JSON request body reaches the app with a lone surrogate in it."""
from __future__ import annotations

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES
from platform_shared.core.json_content_type import is_json_content_type
from platform_shared.core.replace_json_body_surrogates import replace_json_body_surrogates

_TOO_LARGE_DETAIL = "Request body too large"


class JsonBodySurrogateMiddleware:
    """Replaces lone surrogates in the body of a request FastAPI parses as JSON.

    JSON lets a client send one (``"\\ud800"``), and nothing downstream can
    encode it: pydantic's 422 quotes it, a validator that builds a message from
    it fails, and Postgres refuses it. Replacing it once, before the body is
    parsed, covers every route of every app. Add it with
    ``app.add_middleware(JsonBodySurrogateMiddleware)``, before the CORS
    middleware so its 413 carries CORS headers.

    Only a body whose ``Content-Type`` FastAPI parses as JSON is read: multipart
    forms, uploads and other types pass through untouched and unbuffered. A JSON
    body is buffered (FastAPI would do the same), refused with a 413 above
    ``max_body_bytes``, and handed on as one ``http.request`` message. A
    disconnect while it is read is passed on.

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
        headers = Headers(scope=scope) if scope["type"] == "http" else None
        if headers is None or not is_json_content_type(headers.get("content-type"), strict=self._strict_content_type):
            await self.app(scope, receive, send)
            return

        declared = headers.get("content-length")
        if declared is not None and declared.isdigit() and int(declared) > self._max_body_bytes:
            await self._too_large(scope, receive, send)
            return

        messages: list[Message] = []
        chunks: list[bytes] = []
        size = 0
        while True:
            message = await receive()
            messages.append(message)
            if message["type"] != "http.request":
                # A disconnect: the app gets what arrived, then the disconnect.
                await self.app(scope, self._replay(messages, receive), send)
                return
            chunk = message.get("body", b"")
            size += len(chunk)
            if size > self._max_body_bytes:
                await self._too_large(scope, receive, send)
                return
            chunks.append(chunk)
            if not message.get("more_body", False):
                break

        body = replace_json_body_surrogates(b"".join(chunks))
        whole: Message = {"type": "http.request", "body": body, "more_body": False}
        await self.app(self._with_content_length(scope, len(body)), self._replay([whole], receive), send)

    @staticmethod
    def _replay(messages: list[Message], receive: Receive) -> Receive:
        """A ``receive`` that gives ``messages`` first, then whatever the server sends."""
        pending = list(messages)

        async def replayed() -> Message:
            return pending.pop(0) if pending else await receive()

        return replayed

    @staticmethod
    def _with_content_length(scope: Scope, length: int) -> Scope:
        """``scope`` whose ``Content-Length``, if it has one, is true (a body in another encoding changes length)."""
        headers = [(name, str(length).encode("latin-1") if name == b"content-length" else value) for name, value in scope["headers"]]
        return {**scope, "headers": headers}

    @staticmethod
    async def _too_large(scope: Scope, receive: Receive, send: Send) -> None:
        await JSONResponse({"detail": _TOO_LARGE_DETAIL}, status_code=413)(scope, receive, send)


__all__ = ["JsonBodySurrogateMiddleware"]

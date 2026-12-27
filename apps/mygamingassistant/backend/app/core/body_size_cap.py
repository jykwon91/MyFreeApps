"""ASGI middleware capping the request body of ONE route before anything parses it.

FastAPI reads and parses the JSON body before route dependencies run, so a
size check in the route is too late: the whole body is already in memory and
decoded. This reads at most ``max_bytes + 1`` bytes from the socket for the
given path — answering 413 with a fixed code as soon as ``Content-Length`` or
the bytes received say it's too big — then replays the buffered body to the
app. Other paths pass straight through.
"""
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from platform_shared.core.client_disconnected_early import ClientDisconnectedEarly
from platform_shared.core.declared_content_length import declared_content_length
from platform_shared.core.read_request_body import read_request_body
from platform_shared.core.replayed_receive import replayed_receive
from platform_shared.core.request_body_too_large import RequestBodyTooLarge


def _path_without_root(scope: Scope) -> str:
    path = scope.get("path", "")
    root_path = scope.get("root_path", "")
    if root_path and path.startswith(root_path):
        return path[len(root_path) :]
    return path


class BodySizeCapMiddleware:
    def __init__(self, app: ASGIApp, *, path: str, max_bytes: int, detail: str) -> None:
        self.app = app
        self.path = path
        self.max_bytes = max_bytes
        self.detail = detail

    async def _too_large(self, scope: Scope, receive: Receive, send: Send) -> None:
        await JSONResponse({"detail": self.detail}, status_code=413)(scope, receive, send)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope.get("type") != "http" or _path_without_root(scope) != self.path:
            await self.app(scope, receive, send)
            return
        declared = declared_content_length(scope)
        if declared is not None and declared > self.max_bytes:
            await self._too_large(scope, receive, send)
            return
        try:
            body = await read_request_body(receive, max_bytes=self.max_bytes)
        except RequestBodyTooLarge:
            await self._too_large(scope, receive, send)
            return
        except ClientDisconnectedEarly as gone:
            # Client went away; let the app see the disconnect.
            await self.app(scope, replayed_receive(gone.messages, receive), send)
            return
        await self.app(scope, replayed_receive([{"type": "http.request", "body": body, "more_body": False}], receive), send)

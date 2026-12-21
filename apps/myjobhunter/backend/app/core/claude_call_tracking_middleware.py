"""Pure ASGI middleware: every HTTP request gets its own Claude call tracker."""
from __future__ import annotations

from starlette.types import ASGIApp, Receive, Scope, Send

from app.services.ai_usage import claude_call_tracker


class ClaudeCallTrackingMiddleware:
    """Installs the tracker at request entry, so every task the request spawns shares it."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        with claude_call_tracker.track_request():
            await self.app(scope, receive, send)

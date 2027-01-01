"""Types of the conftest fixtures that create and sign in users."""
from collections.abc import Awaitable, Callable
from typing import Any

from httpx import AsyncClient

UserFactory = Callable[[], Awaitable[dict[str, Any]]]
AsUser = Callable[[dict[str, Any]], Awaitable[AsyncClient]]

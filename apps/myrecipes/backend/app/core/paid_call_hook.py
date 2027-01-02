"""A hook a service awaits right before it makes its paid Claude call, once the request has passed every check."""
from collections.abc import Awaitable, Callable

PaidCallHook = Callable[[], Awaitable[None]]

"""The app-level TOTP operations the shared ``/auth/totp`` routes call."""
import uuid
from datetime import datetime
from typing import Any, Protocol


class TotpRouteService(Protocol):
    async def setup_totp(self, user_id: uuid.UUID) -> tuple[str, str]: ...

    async def confirm_totp(
        self, user_id: uuid.UUID, code: str, *, checked_user: Any, keep_session_id: uuid.UUID | None = None,
    ) -> tuple[datetime | None, list[str]]: ...

    async def disable_totp(
        self, user_id: uuid.UUID, code: str, *, checked_user: Any, keep_session_id: uuid.UUID | None = None,
    ) -> datetime | None: ...

    async def validate_totp_for_login(self, email: str, code: str) -> tuple[bool, bool]: ...

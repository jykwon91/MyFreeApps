"""Today's date for one user, in the timezone on their profile."""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.local_date import date_in_zone
from app.repositories.profile import profile_repository


async def today_for_user(db: AsyncSession, user_id: uuid.UUID) -> date:
    profile = await profile_repository.get_by_user_id(db, user_id)
    return date_in_zone(datetime.now(timezone.utc), profile.timezone if profile else None)

"""The organization's "send rent receipts automatically" setting, off until a host turns it on.

Turning it on records the moment. Only receipts queued at or after that moment are
sent automatically (``pending_rent_receipt_auto_send_repo.list_auto_sendable``), so switching
it on never mass-sends the receipts already waiting, and switching it off and on
again does not either: the moment moves to the latest switch-on only when it was off.
"""
from __future__ import annotations

import datetime as _dt
import logging
import uuid

from app.db.session import AsyncSessionLocal, unit_of_work
from app.repositories.organization import organization_repo

logger = logging.getLogger(__name__)


async def is_enabled(organization_id: uuid.UUID) -> bool:
    async with AsyncSessionLocal() as db:
        return await organization_repo.get_receipt_auto_send_since(db, organization_id) is not None


async def set_enabled(*, organization_id: uuid.UUID, enabled: bool) -> bool:
    """Returns the setting as it now stands."""
    async with unit_of_work() as db:
        if enabled:
            await organization_repo.enable_receipt_auto_send(
                db, organization_id, since=_dt.datetime.now(_dt.timezone.utc),
            )
        else:
            await organization_repo.disable_receipt_auto_send(db, organization_id)
    logger.info("Automatic rent receipts %s for org %s", "on" if enabled else "off", organization_id)
    return enabled

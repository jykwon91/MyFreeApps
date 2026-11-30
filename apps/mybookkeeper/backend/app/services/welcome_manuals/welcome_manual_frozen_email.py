"""Tell the host, once, that guessing froze their guide's share link.

Sent by ``welcome_manual_share_service.unlock_public`` after the freeze has
committed. Best effort, like every host notification: a missing address or a
failed send is logged and the freeze stands either way (the host also sees the
guide stop opening for guests).
"""
from __future__ import annotations

import html
import logging
import uuid

from app.core import welcome_manual_frozen_messages as messages
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.user import user_repo
from app.services.system import email_service

logger = logging.getLogger(__name__)


def _body_html(*, title: str, manual_url: str) -> str:
    return f"""\
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto;">
  <p style="margin: 0 0 16px 0; font-size: 15px; color: #374151;">{html.escape(messages.BODY.format(title=title))}</p>
  <p style="margin: 0 0 20px 0; font-size: 14px; color: #6b7280;">{html.escape(messages.HOW_TO)}</p>
  <p style="margin: 0;">
    <a href="{html.escape(manual_url)}"
       style="display: inline-block; background: #2563eb; color: white; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-size: 14px;">
      {html.escape(messages.CALL_TO_ACTION)}
    </a>
  </p>
</div>"""


async def send_share_frozen_email(*, manual_id: uuid.UUID, user_id: uuid.UUID, title: str) -> bool:
    """Email the manual's owner that its share link is frozen. Returns whether it was sent."""
    async with AsyncSessionLocal() as db:
        user = await user_repo.get_by_id(db, user_id)
    if user is None or not user.email:
        logger.warning("Welcome manual %s share frozen and its owner has no email", manual_id)
        return False
    base_url = (settings.app_url or settings.frontend_url).rstrip("/")
    sent = await email_service.send_email(
        [user.email],
        messages.SUBJECT.format(title=title),
        _body_html(title=title, manual_url=f"{base_url}/welcome-manuals/{manual_id}"),
    )
    if not sent:
        logger.warning("Could not email the owner of welcome manual %s that its share froze", manual_id)
    return sent

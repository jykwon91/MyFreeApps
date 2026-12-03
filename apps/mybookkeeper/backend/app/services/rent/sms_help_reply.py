"""The answer to a HELP texted to the reminder number."""
from __future__ import annotations

from urllib.parse import urlsplit

from app.core.sms_keyword_constants import SMS_HELP_REPLY_TEMPLATE


def help_reply(frontend_url: str) -> str:
    """The HELP answer, naming the public site at ``frontend_url`` without its scheme."""
    parts = urlsplit(frontend_url.strip())
    site = f"{parts.netloc}{parts.path}".rstrip("/")
    return SMS_HELP_REPLY_TEMPLATE.format(site=site)

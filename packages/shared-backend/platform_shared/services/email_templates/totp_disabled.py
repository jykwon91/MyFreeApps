"""Shared "two-step sign-in was turned off" email HTML builder."""
import html as html_mod
from datetime import datetime, timezone

from .branding import Branding
from .layout import build_button_html, build_email_layout, build_fallback_link_html


def build_totp_disabled_html(*, disabled_at: datetime, reset_url: str, branding: Branding) -> str:
    """Build the notice sent to the account owner after two-step sign-in is turned off.

    ``disabled_at`` must be timezone-aware; it is shown in UTC.
    """
    at = disabled_at.astimezone(timezone.utc)
    when = f"{at.day} {at:%B %Y} at {at:%H:%M} UTC"
    safe_url = html_mod.escape(reset_url)
    safe_name = html_mod.escape(branding.app_name)

    button = build_button_html(safe_url=safe_url, label="Reset Password", accent_color=branding.accent_color)
    content = f"""\
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #111827; line-height: 1.5;">
        Two-step sign-in was turned off
      </p>
      <p style="margin: 0 0 16px 0; font-size: 15px; color: #374151; line-height: 1.6;">
        Two-step sign-in was turned off on your {safe_name} account on {when}.
        If this was you, there is nothing to do.
      </p>
      <p style="margin: 0 0 20px 0; font-size: 15px; color: #374151; line-height: 1.6;">
        If it wasn't you, reset your password now. Then sign in and turn two-step sign-in back on.
      </p>

{button}

{build_fallback_link_html(safe_url)}"""
    return build_email_layout(content_html=content, branding=branding)

"""Shared verification-email HTML builder."""
import html as html_mod

from .branding import Branding
from .layout import build_button_html, build_email_layout, build_fallback_link_html


def build_verification_html(*, verify_url: str, branding: Branding) -> str:
    """Build the email-verification HTML body branded for the given app.

    The structure (greeting → CTA button → expiry notice → fallback URL →
    footer) is fixed across apps. Only colour, brand name, tagline, and
    footer text vary, all sourced from ``branding``.

    ``verify_url`` is HTML-escaped before substitution; callers may pass
    unescaped URLs.
    """
    safe_url = html_mod.escape(verify_url)
    safe_name = html_mod.escape(branding.app_name)

    button = build_button_html(safe_url=safe_url, label="Verify my email", accent_color=branding.accent_color)
    content = f"""\
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #111827; line-height: 1.5;">
        Welcome to {safe_name}!
      </p>
      <p style="margin: 0 0 20px 0; font-size: 15px; color: #374151; line-height: 1.6;">
        Please verify your email address to activate your account. Click the button below to get started.
      </p>

{button}

      <p style="margin: 0 0 8px 0; font-size: 14px; color: #6b7280; line-height: 1.5;">
        This link expires in 1 hour. If you didn't create this account, you can safely ignore this email.
      </p>
{build_fallback_link_html(safe_url)}"""
    return build_email_layout(content_html=content, branding=branding)

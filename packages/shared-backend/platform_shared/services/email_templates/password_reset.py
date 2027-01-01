"""Shared password-reset email HTML builder."""
import html as html_mod

from .branding import Branding
from .layout import build_button_html, build_email_layout, build_fallback_link_html


def build_password_reset_html(*, reset_url: str, branding: Branding) -> str:
    """Build the password-reset HTML body branded for the given app.

    The structure (header → reset CTA → expiry notice → fallback URL →
    footer) is fixed; only colour, brand name, tagline, and footer text
    vary, all sourced from ``branding``.

    ``reset_url`` is HTML-escaped before substitution.
    """
    safe_url = html_mod.escape(reset_url)

    button = build_button_html(safe_url=safe_url, label="Reset Password", accent_color=branding.accent_color)
    content = f"""\
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #111827; line-height: 1.5;">
        Password reset requested
      </p>
      <p style="margin: 0 0 20px 0; font-size: 15px; color: #374151; line-height: 1.6;">
        We received a request to reset your password. Click the button below to choose a new password.
      </p>

{button}

      <p style="margin: 0 0 8px 0; font-size: 14px; color: #6b7280; line-height: 1.5;">
        This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email &mdash; your password won't be changed.
      </p>
{build_fallback_link_html(safe_url)}"""
    return build_email_layout(content_html=content, branding=branding)

"""The frame and link blocks every shared email template is built from."""
import html as html_mod

from .branding import Branding


def build_email_layout(*, content_html: str, branding: Branding) -> str:
    """Wrap ``content_html`` in the branded header and footer.

    ``content_html`` is inserted as is: callers escape what goes into it.
    """
    safe_name = html_mod.escape(branding.app_name)
    safe_tagline = html_mod.escape(branding.tagline)
    safe_footer = _build_footer(branding)

    return f"""\
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f9fafb; padding: 40px 20px;">
  <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: hidden;">

    <div style="background: {branding.accent_color}; padding: 28px 24px; text-align: center;">
      <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: -0.3px;">
        {branding.header_prefix_html}{safe_name}
      </h1>
      <p style="margin: 6px 0 0 0; color: rgba(255,255,255,0.9); font-size: 14px;">
        {safe_tagline}
      </p>
    </div>

    <div style="padding: 28px 24px;">
{content_html}
    </div>

    <div style="border-top: 1px solid #e5e7eb; padding: 16px 24px; text-align: center;">
      <p style="margin: 0; font-size: 12px; color: #9ca3af;">
        Sent by {safe_footer}
      </p>
    </div>

  </div>
</div>"""


def build_button_html(*, safe_url: str, label: str, accent_color: str) -> str:
    """The call-to-action button. ``safe_url`` is already HTML-escaped."""
    return f"""\
      <div style="text-align: center; margin: 0 0 24px 0;">
        <a href="{safe_url}" style="display: inline-block; background: {accent_color}; color: #ffffff; text-decoration: none; padding: 12px 32px; border-radius: 8px; font-size: 15px; font-weight: 600; letter-spacing: 0.2px;">
          {label}
        </a>
      </div>"""


def build_fallback_link_html(safe_url: str) -> str:
    """The URL in text, for when the button doesn't work. Already HTML-escaped."""
    return f"""\
      <p style="margin: 0; font-size: 13px; color: #9ca3af; line-height: 1.5; word-break: break-all;">
        If the button doesn't work, copy and paste this URL into your browser:<br/>
        <a href="{safe_url}" style="color: #6b7280;">{safe_url}</a>
      </p>"""


def _build_footer(branding: Branding) -> str:
    name = html_mod.escape(branding.app_name)
    if branding.footer_suffix:
        return f"{name} &bull; {html_mod.escape(branding.footer_suffix)}"
    return name

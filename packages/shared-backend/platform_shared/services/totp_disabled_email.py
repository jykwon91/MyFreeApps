"""Tell the account owner that two-step sign-in was turned off."""
import logging
import uuid
from datetime import datetime

from platform_shared.core.boot_guards import check_email_configured
from platform_shared.core.settings import BaseAppSettings
from platform_shared.services.email_not_configured_error import EmailNotConfiguredError
from platform_shared.services.email_send_error import EmailSendError
from platform_shared.services.email_service import EmailService
from platform_shared.services.email_templates import Branding, build_totp_disabled_html

logger = logging.getLogger(__name__)


async def send_totp_disabled_email(
    *,
    settings: BaseAppSettings,
    branding: Branding,
    user_id: uuid.UUID,
    email: str,
    disabled_at: datetime,
) -> None:
    """Send the notice. Never raises: the change it reports is already committed.

    A failure is logged at ERROR with the user id only, never the address. Email
    that can't leave a deployed app counts as one: an app that sends no other mail
    skips the boot guard, and the console backend would "succeed" without sending.
    """
    try:
        check_email_configured(
            email_backend=settings.email_backend,
            smtp_host=settings.smtp_host,
            smtp_user=settings.smtp_user,
            smtp_password=settings.smtp_password,
            environment=settings.environment,
        )
        reset_url = f"{settings.frontend_url.rstrip('/')}/forgot-password"
        await EmailService.from_settings(settings).send_or_raise_async(
            [email],
            f"Two-step sign-in was turned off on your {branding.app_name} account",
            build_totp_disabled_html(disabled_at=disabled_at, reset_url=reset_url, branding=branding),
        )
    except (EmailNotConfiguredError, EmailSendError) as exc:
        # Their messages name settings and mask addresses.
        logger.error(
            "Two-step sign-in disabled email failed for user_id=%s kind=%s smtp_code=%s: %s",
            user_id, getattr(exc, "kind", "not_configured"), getattr(exc, "smtp_code", None), exc,
        )
    except Exception as exc:
        # No traceback or message: either can quote the address.
        logger.error(
            "Two-step sign-in disabled email failed for user_id=%s error=%s",
            user_id, type(exc).__name__,
        )

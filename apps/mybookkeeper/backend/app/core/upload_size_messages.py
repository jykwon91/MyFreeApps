"""Wording for "this upload is too large", shared by the routes and the services.

A route now refuses an oversized file while reading it, before the service sees
the bytes, so both have to say the same thing for the same limit.
"""
from platform_shared.core.upload_size_message import exceeds_limit_message

from app.core.config import settings


def document_too_large_message() -> str:
    """The rejection for a document upload over ``max_upload_size_bytes``."""
    return exceeds_limit_message("File", settings.max_upload_size_bytes)


def attachment_too_large_message(subject: str = "File") -> str:
    """The rejection for an attachment over ``max_blackout_attachment_size_bytes``."""
    return exceeds_limit_message(subject, settings.max_blackout_attachment_size_bytes)

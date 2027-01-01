"""Whether an email address is at a disposable / throwaway inbox service.

A listed domain blocks its subdomains too: services hand out ``anything@<user>.33mail.com`` and
``x@sub.mailinator.com``. Matching is by whole labels, so ``mymailinator.com`` and
``mailinator.com.example.org`` are not blocked. Case, surrounding whitespace, a trailing root dot
(any of the dot spellings IDNA accepts) and internationalised (IDNA) spellings are normalised first.
"""
from __future__ import annotations

from platform_shared.core.disposable_email_domains import DISPOSABLE_EMAIL_DOMAINS


def _ascii_domain(email: str) -> str | None:
    """The address's domain, lowercased and IDNA-encoded; None when there is no usable domain.

    Format checking belongs to ``email-validator`` earlier in the pipeline; a domain IDNA can't
    encode (an empty or over-long label) is left to it.
    """
    if not email or "@" not in email:
        return None
    domain = email.rsplit("@", 1)[-1].strip().lower()
    if not domain:
        return None
    try:
        # IDNA first: it maps the ideographic and fullwidth full stops to "." so the root dot strips.
        ascii_domain = domain.encode("idna").decode("ascii").rstrip(".")
    except UnicodeError:
        return None
    return ascii_domain or None


def is_disposable_email(email: str) -> bool:
    """True when the domain, or any parent domain of it, is on the blocklist."""
    domain = _ascii_domain(email)
    if domain is None:
        return False
    labels = domain.split(".")
    return any(".".join(labels[start:]) in DISPOSABLE_EMAIL_DOMAINS for start in range(len(labels)))


__all__ = ["is_disposable_email"]

import base64
import hmac

from cryptography.fernet import Fernet, InvalidToken

from platform_shared.core.blind_index import blind_index
from platform_shared.core.security import FernetSuite, create_pii_suite, derive_key

from app.core.config import settings
from app.core.email_addresses import normalized_email_address

HKDF_SALT = b"mybookkeeper-v1"
# HKDF info string for the PII key family — distinct from the OAuth-token
# family below so leaking one set of ciphertexts does NOT compromise the
# other. MUST stay byte-identical to what's baked into existing production
# PII columns; changing it would silently make every PII row unreadable.
_MBK_PII_INFO = b"mybookkeeper-pii-encryption"
# HKDF info string for the key that hashes a guest's network before a
# welcome-manual PIN attempt is stored. Changing it (or ENCRYPTION_KEY) only
# starts every network's attempt count afresh.
_GUIDE_UNLOCK_NETWORK_INFO = b"mybookkeeper-guide-unlock-network"
# Key family for phone-number lookup codes (``sms_consents.phone_hash`` and
# ``rent_reminder_sends.recipient_phone_hash``). Changing it, or
# ENCRYPTION_KEY, makes every stored code stop matching: no tenant's sign-up
# is found, so no rent reminder text goes out until each tenant signs up
# again, and tenants' replies go unforwarded (never misrouted) until each
# tenant's next reminder text stores a fresh code.
_MBK_PHONE_LOOKUP_INFO = b"mybookkeeper-phone-lookup-v1"
# Key family for the codes of the address a reminder email went to
# (``rent_reminder_sends.recipient_email_hash``). Changing it, or
# ENCRYPTION_KEY, only means a reminder still being retried is no longer
# recognised as possibly received by an address.
_MBK_REMINDER_EMAIL_LOOKUP_INFO = b"mybookkeeper-reminder-email-lookup-v1"
# Key family for the codes of a tenant's text sign-up link
# (``sms_signup_links.token_hash``). Changing it, or ENCRYPTION_KEY, only
# makes every link already sent stop working; the landlord copies a new one.
_MBK_SMS_SIGNUP_LINK_INFO = b"mybookkeeper-sms-signup-link-v1"


def _derive_fernet(salt: bytes | None, info: bytes = b"mybookkeeper-token-encryption") -> Fernet:
    key = derive_key(settings.encryption_key, salt=salt, info=info)
    return Fernet(base64.urlsafe_b64encode(key))


_fernet: Fernet | None = None
_fernet_legacy: Fernet | None = None
_pii_suite: FernetSuite | None = None
_guide_unlock_network_key: bytes | None = None
_phone_lookup_key: bytes | None = None
_reminder_email_lookup_key: bytes | None = None
_sms_signup_link_key: bytes | None = None


def get_fernet() -> Fernet:
    global _fernet
    if _fernet is None:
        _fernet = _derive_fernet(HKDF_SALT)
    return _fernet


def _get_legacy_fernet() -> Fernet:
    global _fernet_legacy
    if _fernet_legacy is None:
        _fernet_legacy = _derive_fernet(salt=None)
    return _fernet_legacy


def encrypt_token(token: str) -> str:
    return get_fernet().encrypt(token.encode()).decode()


def decrypt_token(token: str) -> str:
    try:
        return get_fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return _get_legacy_fernet().decrypt(token.encode()).decode()


def _get_pii_suite() -> FernetSuite:
    """Lazily build (and cache) the MBK PII Fernet suite.

    Caching matters here — PII columns are encrypted/decrypted on every
    Inquiry / Applicant read & write. Re-deriving the HKDF key on each call
    would be a measurable perf regression vs. the pre-promotion behaviour.
    """
    global _pii_suite
    if _pii_suite is None:
        _pii_suite = create_pii_suite(
            settings.encryption_key,
            salt=HKDF_SALT,
            info=_MBK_PII_INFO,
        )
    return _pii_suite


def encrypt_pii(value: str) -> str:
    """Encrypt PII with MBK's PII key family.

    Thin wrapper around the shared :class:`FernetSuite` from
    ``platform_shared.core.security``. Same `(str) -> str` signature as
    before — call sites are unchanged.
    """
    return _get_pii_suite().encrypt(value)


def decrypt_pii(ciphertext: str) -> str:
    """Decrypt PII produced by :func:`encrypt_pii`.

    Same `(str) -> str` signature as before — call sites are unchanged.
    """
    return _get_pii_suite().decrypt(ciphertext)


def phone_lookup_hash(e164: str) -> str:
    """The keyed one-way code for a phone number, given exactly as E.164.

    Stored beside each text sign-up, so a tenant's newest answer can be found
    by number, and beside each reminder text, so a tenant's reply can be
    matched to the texts sent to its number, without decrypting anyone's
    phone number. Callers must pass the E.164 form, or the same number gives
    different codes.
    """
    global _phone_lookup_key
    if _phone_lookup_key is None:
        _phone_lookup_key = derive_key(
            settings.encryption_key, salt=HKDF_SALT, info=_MBK_PHONE_LOOKUP_INFO,
        )
    return blind_index(_phone_lookup_key, e164)


def reminder_email_lookup_hash(address: str) -> str:
    """The keyed one-way code for the address a reminder email goes to.

    Case and surrounding spaces don't change it, as they don't make a second
    address.
    """
    global _reminder_email_lookup_key
    if _reminder_email_lookup_key is None:
        _reminder_email_lookup_key = derive_key(
            settings.encryption_key, salt=HKDF_SALT, info=_MBK_REMINDER_EMAIL_LOOKUP_INFO,
        )
    return blind_index(_reminder_email_lookup_key, normalized_email_address(address))


def sms_signup_link_token_hash(token: str) -> str:
    """The keyed code of a text sign-up link's token: only the code is stored,
    so a database copy can't be turned back into working links."""
    global _sms_signup_link_key
    if _sms_signup_link_key is None:
        _sms_signup_link_key = derive_key(
            settings.encryption_key, salt=HKDF_SALT, info=_MBK_SMS_SIGNUP_LINK_INFO,
        )
    return blind_index(_sms_signup_link_key, token)


def admin_api_key_matches(provided: str, configured: str) -> bool:
    """Constant-time comparison of the static admin API key.

    Both sides are encoded to bytes so ``hmac.compare_digest`` accepts
    non-ASCII header values instead of raising ``TypeError``.
    """
    return hmac.compare_digest(provided.encode(), configured.encode())


def guide_unlock_network_digest(network_key: str) -> str:
    """Keyed SHA-256 (hex) of a ``client_network_key``, so stored welcome-manual
    PIN attempts don't hold guests' addresses. Deterministic, so the attempt
    row is still found by equality; keyed, so the 2**32 IPv4 addresses can't be
    hashed back from a database copy without ENCRYPTION_KEY."""
    global _guide_unlock_network_key
    if _guide_unlock_network_key is None:
        _guide_unlock_network_key = derive_key(
            settings.encryption_key, salt=HKDF_SALT, info=_GUIDE_UNLOCK_NETWORK_INFO,
        )
    return blind_index(_guide_unlock_network_key, network_key)

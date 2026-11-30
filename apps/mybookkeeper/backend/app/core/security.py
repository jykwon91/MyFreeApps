import base64
import hashlib
import hmac

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes

from platform_shared.core.security import FernetSuite, create_pii_suite

from app.core.config import settings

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


def _derive_fernet(salt: bytes | None, info: bytes = b"mybookkeeper-token-encryption") -> Fernet:
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=info,
    )
    key = hkdf.derive(settings.encryption_key.encode())
    return Fernet(base64.urlsafe_b64encode(key))


_fernet = None
_fernet_legacy = None
_pii_suite: FernetSuite | None = None
_guide_unlock_network_key: bytes | None = None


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
        hkdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=HKDF_SALT, info=_GUIDE_UNLOCK_NETWORK_INFO)
        _guide_unlock_network_key = hkdf.derive(settings.encryption_key.encode())
    return hmac.new(_guide_unlock_network_key, network_key.encode(), hashlib.sha256).hexdigest()

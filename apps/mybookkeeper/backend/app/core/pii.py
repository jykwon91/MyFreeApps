"""PII masking utilities for sensitive fields (SSN, TIN, account numbers)."""
import re

_SSN_PATTERN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_TIN_PATTERN = re.compile(r"\b\d{9}\b")

PII_FIELD_IDS = frozenset({
    "recipient_tin",
    "payer_tin",
    "ssn",
    "social_security_number",
    "account_number",
    "recipient_ssn",
    "payer_ssn",
    "issuer_ein",
    "employee_ssn",
    "employer_ein",
    "payer_ein",
    "lender_tin",
    "borrower_tin",
    "issuer_tin",
})

# Shape produced by mask_pii for PII_FIELD_IDS: "***" + last 4, or "****".
_MASKED_PII_PATTERN = re.compile(r"^\*{3}.{4}$|^\*{4}$")


# Tokens mask_pii writes inside free text: "***-**-1234" and "*****1234".
_MASK_TOKEN_PATTERN = re.compile(r"\*\*\*-\*\*-\d{4}|\*{5}\d{4}")


REDACTED = "[redacted]"

# What can sit between the digit groups of an identifier: hyphens and the dashes
# and minus signs PDFs and OCR produce (U+2010 to U+2015, U+2212), whitespace,
# dots and slashes. Up to three, so "123 - 45 - 6789" is one.
_SEP = r"[-\u2010-\u2015\u2212\s./]"

# Identifier shapes redact_identifiers removes (SSNs and EINs are the last
# pattern's 9-digit case). Each quantifier is bounded or starts at a digit, so
# matching is linear.
_IDENTIFIER_PATTERNS = (
    re.compile(r"[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}"),  # email
    re.compile(rf"(?<!\d)\(?\d{{3}}\)?{_SEP}{{1,3}}\d{{3}}{_SEP}{{1,3}}\d{{4}}(?!\d)"),  # phone
    # 9 or more digits, with separators between any: EINs, TINs, account and
    # card numbers of any length. Only digits bound it, so letters or "_" beside
    # it don't hide it.
    re.compile(rf"(?<!\d)\d(?:{_SEP}{{0,3}}\d){{8,}}(?!\d)"),
)

# Four or more digits in a row: an account tail ("...4821"), a street number, a policy number.
_LONG_NUMBER = re.compile(r"\d{4,}")
_EXTRA_SPACE = re.compile(r"\s{2,}")


def without_long_numbers(text: str | None) -> str | None:
    """``text`` with every run of 4+ digits removed; None when nothing is left."""
    if text is None:
        return None
    cleaned = _EXTRA_SPACE.sub(" ", _LONG_NUMBER.sub("", text)).strip(" -–·.#")
    return cleaned or None


def redact_identifiers(value: str) -> str:
    """Free text with every SSN, EIN, account-number, email and phone shape
    replaced by ``[redacted]``, last digits included. For text that leaves for
    a third party; ``mask_pii`` (last-4 kept) is for what the owner sees."""
    for pattern in _IDENTIFIER_PATTERNS:
        value = pattern.sub(REDACTED, value)
    return value


def has_pii_pattern(value: str) -> bool:
    """True when free text holds an SSN/TIN that mask_pii would rewrite."""
    return _SSN_PATTERN.search(value) is not None or _TIN_PATTERN.search(value) is not None


def has_mask_token(value: str) -> bool:
    return _MASK_TOKEN_PATTERN.search(value) is not None


def is_masked_pii(field_id: str, value: str) -> bool:
    """True when value is a masked rendering of a PII field, not a real value."""
    return field_id in PII_FIELD_IDS and _MASKED_PII_PATTERN.match(value) is not None


def mask_pii(field_id: str, value: object) -> object:
    """Mask PII values before sending to the frontend.

    Known PII fields are fully masked except the last 4 characters.
    Free-text values are scanned for SSN/TIN patterns and partially redacted.
    """
    if value is None:
        return None
    if field_id in PII_FIELD_IDS:
        s = str(value)
        if len(s) >= 4:
            return "***" + s[-4:]
        return "****"
    if isinstance(value, str):
        value = _SSN_PATTERN.sub(lambda m: "***-**-" + m.group()[-4:], value)
        value = _TIN_PATTERN.sub(lambda m: "*****" + m.group()[-4:], value)
    return value

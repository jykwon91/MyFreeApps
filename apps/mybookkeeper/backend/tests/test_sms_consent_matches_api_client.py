"""The sign-up page shows exactly the words each record stores.

The server stores ``SMS_CONSENT_TEXT`` for the version it accepts; the page
renders the same words from ``api-client/src/constants/smsConsent.ts``.
"""
import json
import re
from pathlib import Path

from app.core.sms_consent_constants import (
    SMS_CONSENT_CHECKBOX_LABEL,
    SMS_CONSENT_DISCLOSURE,
    SMS_CONSENT_PRIVACY_PATH,
    SMS_CONSENT_TERMS_PATH,
    SMS_CONSENT_VERSION,
)

_TS = Path(__file__).parents[2] / "api-client" / "src" / "constants" / "smsConsent.ts"


def _source() -> str:
    return _TS.read_text(encoding="utf-8")


def _string_constant(name: str) -> str:
    match = re.search(rf'export const {name} = ("(?:[^"\\]|\\.)*");', _source())
    assert match, f"smsConsent.ts no longer has `export const {name} = \"...\";`"
    return json.loads(match.group(1))


def _disclosure() -> tuple[str, ...]:
    match = re.search(r"export const SMS_CONSENT_DISCLOSURE = \[(.*?)\] as const;", _source(), re.DOTALL)
    assert match, "smsConsent.ts no longer has `export const SMS_CONSENT_DISCLOSURE = [...] as const;`"
    return tuple(json.loads(literal) for literal in re.findall(r'"(?:[^"\\]|\\.)*"', match.group(1)))


def test_version_matches() -> None:
    assert _string_constant("SMS_CONSENT_VERSION") == SMS_CONSENT_VERSION


def test_checkbox_label_matches() -> None:
    assert _string_constant("SMS_CONSENT_CHECKBOX_LABEL") == SMS_CONSENT_CHECKBOX_LABEL


def test_disclosure_matches_sentence_for_sentence() -> None:
    assert _disclosure() == SMS_CONSENT_DISCLOSURE


def test_links_match() -> None:
    assert _string_constant("SMS_CONSENT_PRIVACY_PATH") == SMS_CONSENT_PRIVACY_PATH
    assert _string_constant("SMS_CONSENT_TERMS_PATH") == SMS_CONSENT_TERMS_PATH

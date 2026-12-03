"""The answer to a HELP texted to the reminder number."""
from __future__ import annotations

import pytest

from app.core.sms_consent_constants import SMS_CONSENT_DISCLOSURE
from app.core.sms_keyword_constants import SMS_SINGLE_SEGMENT_LENGTH
from app.services.rent.sms_help_reply import help_reply

PRODUCTION = "https://mybookkeeper.myfreeapps.org"
# The GSM-7 basic set's printable ASCII: anything else makes a text UCS-2 (70 characters a segment).
_GSM7_ASCII = set(
    "@$\n\r !\"#%&'()*+,-./0123456789:;<=>?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_"
)


@pytest.mark.parametrize("url", [PRODUCTION, f"{PRODUCTION}/", f" {PRODUCTION}/ "])
def test_names_the_public_about_page_without_its_scheme(url: str) -> None:
    assert help_reply(url).endswith("Help: mybookkeeper.myfreeapps.org/about")


def test_fits_one_gsm7_segment_in_production() -> None:
    reply = help_reply(PRODUCTION)
    assert len(reply) <= SMS_SINGLE_SEGMENT_LENGTH
    assert set(reply) <= _GSM7_ASCII


def test_says_who_is_texting_what_and_how_to_stop() -> None:
    reply = help_reply(PRODUCTION)
    assert reply.startswith("MyBookkeeper:")
    assert "rent reminders for your landlord" in reply
    assert "1-5 msgs/mo" in reply
    assert "Msg&data rates may apply." in reply
    assert "Reply STOP to opt out." in reply


def test_matches_what_the_sign_up_page_promised() -> None:
    """The page says 1 to 5 a month and STOP to opt out; the reply must not say otherwise."""
    assert any("1 to 5" in sentence for sentence in SMS_CONSENT_DISCLOSURE)
    assert "Reply STOP to opt out, HELP for help." in SMS_CONSENT_DISCLOSURE

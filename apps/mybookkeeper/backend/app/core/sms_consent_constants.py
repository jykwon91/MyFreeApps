"""The words a tenant agrees to on the public text sign-up page (``/sms-signup``).

Each sign-up stores ``SMS_CONSENT_VERSION`` and ``SMS_CONSENT_TEXT`` exactly as
the page showed them, so a record proves what was agreed to. The page repeats
these words in ``api-client/src/constants/smsConsent.ts``;
``tests/test_sms_consent_matches_api_client.py`` fails if the two drift.

Change any wording here and there together, and give it a new version: the
server refuses a sign-up sent from a page showing another version.

Frequency is what the reminder code sends: one reminder per rent due date
(``UNIQUE (plan_id, due_date, channel)`` on ``rent_reminder_sends``), with
weekly or monthly due dates, so at most five in a month.
"""
from typing import Final, get_args

from platform_shared.core.sql_in_list import sql_in_list

from app.core.sms_consent_source import SmsConsentSource

SMS_CONSENT_VERSION: Final = "2026-11-30"

SMS_CONSENT_CHECKBOX_LABEL: Final = "I agree to receive SMS messages from MyBookkeeper"

SMS_CONSENT_DISCLOSURE: Final[tuple[str, ...]] = (
    "MyBookkeeper texts rent reminders and related account messages about your tenancy, "
    "for your landlord.",
    "Message frequency varies: one reminder before each rent due date, usually 1 to 5 "
    "messages a month.",
    "Message and data rates may apply.",
    "Reply STOP to opt out, HELP for help.",
    "Agreeing is optional. You don't have to agree to rent or to send this form.",
)

# The public sign-up page itself, as the landlord is pointed to it.
SMS_SIGNUP_PATH: Final = "/sms-signup"
SMS_CONSENT_PRIVACY_PATH: Final = "/privacy"
SMS_CONSENT_TERMS_PATH: Final = "/terms#text-messages"

SMS_CONSENT_TEXT: Final = "\n".join((
    SMS_CONSENT_CHECKBOX_LABEL,
    " ".join(SMS_CONSENT_DISCLOSURE),
    f"Privacy Policy: {SMS_CONSENT_PRIVACY_PATH}",
    f"Terms of Service: {SMS_CONSENT_TERMS_PATH}",
))

SMS_SIGNUP_NAME_MAX_LENGTH: Final = 200
SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH: Final = 32
SMS_CONSENT_VERSION_MAX_LENGTH: Final = 32
SMS_CONSENT_TEXT_MAX_LENGTH: Final = 2000
SMS_SIGNUP_USER_AGENT_MAX_LENGTH: Final = 500

SMS_CONSENT_SOURCE_WEB_FORM: Final[SmsConsentSource] = "web_form"
SMS_CONSENT_SOURCE_TEXT_REPLY: Final[SmsConsentSource] = "text_reply"
SMS_CONSENT_SOURCES: Final[tuple[SmsConsentSource, ...]] = get_args(SmsConsentSource)
SMS_CONSENT_SOURCES_SQL: Final = sql_in_list(SMS_CONSENT_SOURCES)
SMS_CONSENT_SOURCE_MAX_LENGTH: Final = 16
# Each source carries exactly its own fields: a web form row its wording and
# version and no MessageSid; a text reply its MessageSid and nothing else. A web
# form row sent from the open page has the typed name (``SmsSignupRequest``
# requires it); one sent through a tenant's own link has no name, since the
# link says whose it is (``applicant_id``, cleared if that tenant is deleted).
SMS_CONSENT_SOURCE_FIELDS_CHECK: Final = (
    "(source = 'web_form' AND consent_version IS NOT NULL"
    " AND consent_text IS NOT NULL AND provider_message_id IS NULL)"
    " OR (source = 'text_reply' AND signup_name IS NULL AND consent_version IS NULL"
    " AND consent_text IS NULL AND client_ip IS NULL AND user_agent IS NULL"
    " AND applicant_id IS NULL AND provider_message_id IS NOT NULL)"
)

# Per client network (and 5x per IPv6 /48). A household signs up a few people;
# this stops a script from filling the table.
SMS_SIGNUP_RATE_LIMIT_MAX: Final = 10
SMS_SIGNUP_RATE_LIMIT_WINDOW_SECONDS: Final = 3600

SMS_SIGNUP_VERSION_MISMATCH_DETAIL: Final = (
    "This page is out of date. Reload it, then send the form again."
)
SMS_CONSENTS_NOT_ALLOWED_DETAIL: Final = (
    "Only the account that sends MyBookkeeper's texts can see text sign-ups."
)

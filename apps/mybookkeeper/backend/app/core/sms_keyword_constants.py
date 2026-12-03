"""What the reminder number texts back when a tenant asks for HELP.

Carriers want a HELP answer to name the program, say what the texts are and
how often, and how to opt out and get help. It repeats the sign-up page's
wording (``sms_consent_constants``) and the Terms' "Text messages" section:
reminders for the tenant's landlord, usually 1 to 5 a month, STOP to opt out,
and the public About page (which explains the texts and names the business)
for help. MyBookkeeper has no support email or phone yet, so the About page is
the contact.

Plain ASCII keeps it GSM-7, and ``tests/test_sms_help_reply.py`` keeps it to
one 160-character segment with the production address.
"""
from typing import Final

SMS_HELP_REPLY_TEMPLATE: Final = (
    "MyBookkeeper: rent reminders for your landlord, 1-5 msgs/mo. "
    "Msg&data rates may apply. Reply STOP to opt out. Help: {site}/about"
)
SMS_SINGLE_SEGMENT_LENGTH: Final = 160

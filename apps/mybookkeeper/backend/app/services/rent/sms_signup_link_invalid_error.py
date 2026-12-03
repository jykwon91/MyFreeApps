"""Raised for a sign-up link that is unknown, expired, already used by a yes,
or whose tenant is gone. One error for all of them, so the public page can't
tell which links ever existed."""


class SmsSignupLinkInvalidError(LookupError):
    pass

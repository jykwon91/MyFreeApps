"""Raised when an account that doesn't own texting asks for the text sign-ups."""


class SmsConsentsNotAllowedError(Exception):
    pass

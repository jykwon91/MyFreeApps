"""A property named for a personal transaction, which is never filed under one.

A ``ValueError`` so the transaction routes answer 422 with the message.
"""


class PersonalPropertyError(ValueError):
    pass

class SessionEndedError(Exception):
    """The caller's session was ended by a password or 2FA change while their request ran."""

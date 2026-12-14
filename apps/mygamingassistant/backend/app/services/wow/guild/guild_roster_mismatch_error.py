"""A roster whose members and unlisted entries don't add up to its size: it is never stored."""


class GuildRosterMismatchError(Exception):
    pass

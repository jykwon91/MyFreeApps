"""A create arrived for a record the owner has since deleted (a stale offline write)."""


class RecordDeletedError(Exception):
    pass

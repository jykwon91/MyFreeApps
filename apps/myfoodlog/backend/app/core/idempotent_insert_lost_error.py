"""An idempotent insert conflicted with a row that was gone again by the time it was read, twice in a row."""


class IdempotentInsertLostError(RuntimeError):
    pass

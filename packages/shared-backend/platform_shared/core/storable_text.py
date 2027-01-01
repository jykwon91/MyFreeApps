"""Whether Postgres can take a string at all."""


def is_storable_text(value: str) -> bool:
    """False with a NUL or half a surrogate pair in it, which make even a lookup fail."""
    return "\0" not in value and not any("\ud800" <= character <= "\udfff" for character in value)

"""The answer a signed-in request gets when its session ended while it ran."""
from typing import NoReturn

from fastapi import HTTPException


def refuse_as_signed_out() -> NoReturn:
    """Raise what the auth dependency would, now that the caller's token is dead."""
    raise HTTPException(status_code=401, detail="Unauthorized")

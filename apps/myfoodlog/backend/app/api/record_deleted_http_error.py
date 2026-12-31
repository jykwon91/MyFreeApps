"""The 410 Gone a create gets for a record the owner deleted, with a code a client can branch on."""
from fastapi import HTTPException, status

RECORD_DELETED_CODE = "record_deleted"


def record_deleted_http_error(label: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_410_GONE,
        detail={"code": RECORD_DELETED_CODE, "message": f"This {label} was deleted; it can't be created again"},
    )

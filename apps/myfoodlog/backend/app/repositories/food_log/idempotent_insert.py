"""Insert a row unless the user already has it, then read back whichever row is there.

``ON CONFLICT DO NOTHING`` makes the insert safe to repeat; the select returns the first row on a repeat. A
concurrent delete or merge can remove the conflicting row between the two statements, so a miss tries the
insert once more before giving up. A parent deleted between the service's check and the insert breaks a
foreign key: ``parent_missing`` maps the constraint's name to the not-found error to raise instead.
"""
from collections.abc import Awaitable, Callable, Mapping

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.idempotent_insert_lost_error import IdempotentInsertLostError
from app.db.base import Base

_ATTEMPTS = 2


async def insert_or_get[RowT: Base](
    db: AsyncSession,
    model: type[RowT],
    values: Mapping[str, object],
    *,
    find: Callable[[], Awaitable[RowT | None]],
    constraint: str | None = None,
    parent_missing: Mapping[str, type[Exception]] | None = None,
) -> tuple[RowT, bool]:
    """Returns the row and whether this call created it. ``constraint`` limits the conflict to one unique key."""
    for _ in range(_ATTEMPTS):
        statement = insert(model).values(dict(values))
        statement = statement.on_conflict_do_nothing(constraint=constraint) if constraint else statement.on_conflict_do_nothing()
        try:
            inserted = await db.execute(statement.returning(model.__table__.c.id))
        except IntegrityError as exc:
            violated = getattr(exc.orig.__cause__, "constraint_name", None)
            if violated in (parent_missing or {}):
                raise parent_missing[violated] from exc
            raise
        row = await find()
        if row is not None:
            return row, inserted.scalar_one_or_none() is not None
    raise IdempotentInsertLostError

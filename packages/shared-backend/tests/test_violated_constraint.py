"""``violated_constraint_name`` reads the constraint off the driver error, never its message text."""
from __future__ import annotations

from sqlalchemy.exc import IntegrityError

from platform_shared.db.violated_constraint import violated_constraint_name


class _DriverError(Exception):
    def __init__(self, constraint_name: str | None) -> None:
        super().__init__("duplicate key value violates unique constraint")
        self.constraint_name = constraint_name


class _AdaptedError(Exception):
    """SQLAlchemy's asyncpg adapter: the driver error is its ``__cause__``."""


def _integrity_error(orig: BaseException) -> IntegrityError:
    return IntegrityError("INSERT ...", {}, orig)


def test_the_name_comes_from_the_wrapped_asyncpg_error() -> None:
    adapted = _AdaptedError("wrapped")
    adapted.__cause__ = _DriverError("uq_widget_name")
    assert violated_constraint_name(_integrity_error(adapted)) == "uq_widget_name"


def test_a_driver_error_seen_directly_also_names_it() -> None:
    assert violated_constraint_name(_integrity_error(_DriverError("uq_widget_name"))) == "uq_widget_name"


def test_an_error_without_a_constraint_name_gives_none() -> None:
    assert violated_constraint_name(_integrity_error(ValueError("no name here"))) is None

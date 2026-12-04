"""storable_exception_text: an exception's text with database values withheld."""
from __future__ import annotations

from collections.abc import Callable

import pytest

from platform_shared.core.database_error_summary import summarize_database_error
from platform_shared.core.storable_exception_text import storable_exception_text
from tests.database_error_samples import (
    PROBE_FRAGMENTS,
    check_violation,
    driver_error_of,
    sqlite_unique_violation,
    unique_violation,
)


def _holds_a_value(text: str) -> bool:
    return any(fragment in text for fragment in PROBE_FRAGMENTS)


@pytest.mark.parametrize("make_error", [unique_violation, check_violation, sqlite_unique_violation])
def test_a_database_error_is_its_summary(make_error: Callable[[], BaseException]) -> None:
    error = make_error()
    assert _holds_a_value(str(error))

    assert storable_exception_text(error) == summarize_database_error(error)
    assert not _holds_a_value(storable_exception_text(error))


@pytest.mark.parametrize(
    "restate",
    [str, lambda error: str(error.orig), lambda error: driver_error_of(error).detail],
    ids=["str", "orig", "driver-detail"],
)
def test_an_error_raised_from_one_does_not_repeat_it(restate: Callable[..., str]) -> None:
    cause = unique_violation()
    try:
        raise RuntimeError(f"Saving the user failed: {restate(cause)}") from cause
    except RuntimeError as error:
        text = storable_exception_text(error)

    assert text.startswith("Saving the user failed: ")
    assert not _holds_a_value(text)


def test_database_text_with_no_exception_behind_it_is_withheld() -> None:
    error = RuntimeError(f"Saving the user failed: {unique_violation()}")

    text = storable_exception_text(error)

    assert text.startswith("Saving the user failed: ")
    assert not _holds_a_value(text)


def test_any_other_error_keeps_its_text() -> None:
    assert storable_exception_text(ValueError("the file is empty")) == "the file is empty"

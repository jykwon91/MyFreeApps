"""``compares_models_with_migrations`` accepts the real comparison and refuses a test that doesn't run it."""
from __future__ import annotations

import pytest

from tests.models_match_migrations_test_checks import compares_models_with_migrations

_IMPORTS = """
from platform_shared.testing.models_match_migrations import assert_models_match_migrations
import pytest
"""
_CALL = "await assert_models_match_migrations(db_engine, Base.metadata)"


def _source(body: str, imports: str = _IMPORTS, decorator: str = "") -> str:
    return f"{imports}\n{decorator}\nasync def test_x(db_engine):\n    {body}\n"


def test_the_real_comparison_counts() -> None:
    assert compares_models_with_migrations(_source(_CALL))


@pytest.mark.parametrize(
    "source",
    [
        pytest.param("", id="empty"),
        pytest.param(_source("pass"), id="never-compares"),
        pytest.param(_source(_CALL, decorator="@pytest.mark.skip"), id="skipped"),
        pytest.param(_source(_CALL, decorator="@pytest.mark.skipif(True, reason='x')"), id="skipif"),
        pytest.param(_source(_CALL) + "\npytestmark = pytest.mark.skip\n", id="module-marked"),
        pytest.param(_source(_CALL, imports=_IMPORTS.replace("assert_models_match_migrations", "other")), id="not-imported"),
        pytest.param(_source(_CALL).replace("async def test_x", "async def helper_x"), id="not-a-test"),
    ],
)
def test_anything_else_does_not(source: str) -> None:
    assert not compares_models_with_migrations(source)

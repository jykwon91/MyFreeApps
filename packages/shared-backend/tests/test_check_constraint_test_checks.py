"""``checks_the_migrated_database`` accepts the real comparison and refuses a test that doesn't run it."""
from __future__ import annotations

import pytest

from tests.check_constraint_test_checks import checks_the_migrated_database

_IMPORTS = """
from platform_shared.testing.check_constraint_drift import assert_checks_match_database
from platform_shared.testing.migrated_database import migrated_database_url
import pytest
"""
_CALL = "assert_checks_match_database(Base.metadata, migrated_database_url('DATABASE_URL_SYNC'))"


def _source(body: str, imports: str = _IMPORTS, decorator: str = "") -> str:
    return f"{imports}\n{decorator}\ndef test_x():\n    {body}\n"


def test_the_real_comparison_counts() -> None:
    assert checks_the_migrated_database(_source(_CALL))


@pytest.mark.parametrize(
    "source",
    [
        pytest.param("", id="empty"),
        pytest.param(_source("pass"), id="never-compares"),
        pytest.param(_source("assert_checks_match_database(Base.metadata, 'postgresql://x')"), id="url-not-from-the-helper"),
        pytest.param(_source(_CALL, decorator="@pytest.mark.skip"), id="skipped"),
        pytest.param(_source(_CALL, decorator="@pytest.mark.skipif(True, reason='x')"), id="skipif"),
        pytest.param(_source(_CALL) + "\npytestmark = pytest.mark.skip\n", id="module-marked"),
        pytest.param(_source(_CALL, imports=_IMPORTS.replace("assert_checks_match_database", "other")), id="helper-not-imported"),
        pytest.param(_source(_CALL).replace("def test_x", "def helper_x"), id="not-a-test"),
    ],
)
def test_anything_else_does_not(source: str) -> None:
    assert not checks_the_migrated_database(source)

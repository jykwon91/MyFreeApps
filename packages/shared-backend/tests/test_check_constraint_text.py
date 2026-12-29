"""``normalise_check_text`` gives a model's CHECK and Postgres's rewrite of it the same spelling, and no more."""
from __future__ import annotations

import pytest

from platform_shared.testing.check_constraint_text import normalise_check_text

_EQUAL_PAIRS = [
    pytest.param(
        "status IN ('a','b','c')",
        "CHECK (((status)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying, 'c'::character varying])::text[])))",
        id="in-list-vs-any-array",
    ),
    pytest.param("status IN ('c', 'a', 'b')", "status IN ('a','b','c')", id="in-list-order"),
    pytest.param("language_code IN ('es')", "CHECK (((language_code)::text = 'es'::text))", id="single-value-list"),
    pytest.param(
        "category NOT IN ('x', 'y')",
        "CHECK (((category)::text <> ALL ((ARRAY['x'::character varying, 'y'::character varying])::text[])))",
        id="not-in",
    ),
    pytest.param(
        "score IS NULL OR (score >= 0 AND score <= 100)",
        "CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (100)::numeric))))",
        id="parentheses-and-numeric-casts",
    ),
    pytest.param("rating BETWEEN 1 AND 5", "CHECK (((rating >= 1) AND (rating <= 5)))", id="between"),
    pytest.param("status != 'x'", "CHECK (((status)::text <> 'x'::text))", id="not-equal-spelling"),
    pytest.param("check_out > check_in", "CHECK ((check_out > check_in))", id="column-named-check"),
    pytest.param("length(trim(name)) > 0", "CHECK ((length(TRIM(BOTH FROM name)) > 0))", id="trim"),
    pytest.param(
        "kind IN ('a') AND flag",
        "CHECK ((((kind)::text = 'a'::text) AND flag)) NOT VALID",
        id="not-valid-suffix",
    ),
    pytest.param(
        "x = CAST(date_trunc('month', x) AS DATE)",
        "CHECK ((x = (date_trunc('month'::text, (x)::timestamp with time zone))::date))",
        id="sql-cast",
    ),
    pytest.param(
        "classification IN ('A', 'B')",
        "CHECK ((classification = ANY (ARRAY['A'::propertyclassification, 'B'::propertyclassification])))",
        id="enum-cast",
    ),
]

_DIFFERENT_PAIRS = [
    pytest.param("status IN ('a','b')", "status IN ('a','b','c')", id="value-added"),
    pytest.param("status IN ('a','b')", "status IN ('a','B')", id="literal-case-matters"),
    pytest.param("amount >= 0", "amount > 0", id="comparison"),
    pytest.param("amount >= 0", "balance >= 0", id="column"),
    pytest.param("a IS NULL OR b IN ('x')", "b IN ('x')", id="clause-dropped"),
    pytest.param("status IN ('a, b')", "status IN ('a','b')", id="comma-inside-literal"),
]


@pytest.mark.parametrize(("model", "database"), _EQUAL_PAIRS)
def test_same_condition_normalises_to_the_same_text(model: str, database: str) -> None:
    assert normalise_check_text(model) == normalise_check_text(database)


@pytest.mark.parametrize(("left", "right"), _DIFFERENT_PAIRS)
def test_different_conditions_stay_different(left: str, right: str) -> None:
    assert normalise_check_text(left) != normalise_check_text(right)

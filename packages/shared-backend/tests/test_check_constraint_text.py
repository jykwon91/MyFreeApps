"""``canonical_definition`` evens out only ``NOT VALID`` and the order of an ``ARRAY[...]`` list."""
from __future__ import annotations

from platform_shared.testing.check_constraint_text import canonical_definition


def test_not_valid_is_dropped() -> None:
    assert canonical_definition("CHECK ((x > 0)) NOT VALID") == "CHECK ((x > 0))"


def test_array_items_are_sorted() -> None:
    left = "CHECK (((s)::text = ANY ((ARRAY['b'::character varying, 'a'::character varying])::text[])))"
    right = "CHECK (((s)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying])::text[])))"
    assert canonical_definition(left) == canonical_definition(right)


def test_array_items_with_commas_and_brackets_stay_whole() -> None:
    left = canonical_definition("ARRAY['b, c'::text, 'a]'::text]")
    assert left == "ARRAY['a]'::text, 'b, c'::text]"


def test_a_different_value_list_stays_different() -> None:
    assert canonical_definition("ARRAY['a'::text]") != canonical_definition("ARRAY['a'::text, 'b'::text]")


def test_grouping_is_not_touched() -> None:
    assert canonical_definition("CHECK ((a OR (b AND c)))") != canonical_definition("CHECK (((a OR b) AND c))")


def test_a_literal_that_looks_like_an_array_is_left_alone() -> None:
    definition = "CHECK ((s = 'ARRAY[b, a]'::text))"
    assert canonical_definition(definition) == definition


def test_two_arrays_are_each_sorted() -> None:
    assert canonical_definition("ARRAY['b', 'a'] AND ARRAY['d', 'c']") == "ARRAY['a', 'b'] AND ARRAY['c', 'd']"


def test_a_quote_heavy_unclosed_array_is_handled_in_linear_time() -> None:
    assert canonical_definition("ARRAY[" + "'" * 5000) == "ARRAY[" + "'" * 5000

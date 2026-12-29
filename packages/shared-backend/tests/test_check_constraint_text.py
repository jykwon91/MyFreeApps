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

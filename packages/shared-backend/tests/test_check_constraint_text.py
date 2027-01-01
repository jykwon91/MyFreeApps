"""``canonical_definition`` evens out only ``NOT VALID`` and the order of an ``ARRAY[...]`` list."""
from __future__ import annotations

from platform_shared.testing.check_constraint_text import canonical_definition


def test_not_valid_is_dropped() -> None:
    assert canonical_definition("CHECK ((x > 0)) NOT VALID") == "CHECK ((x > 0))"


def test_list_items_are_sorted() -> None:
    left = "CHECK (((s)::text = ANY ((ARRAY['b'::character varying, 'a'::character varying])::text[])))"
    right = "CHECK (((s)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying])::text[])))"
    assert canonical_definition(left) == canonical_definition(right)


def test_list_items_with_commas_and_brackets_stay_whole() -> None:
    left = canonical_definition("CHECK ((s = ANY (ARRAY['b,c'::text, 'a]'::text])))")
    assert left == "CHECK ((s = ANY (ARRAY['a]'::text, 'b,c'::text])))"


def test_a_not_in_list_is_sorted_too() -> None:
    left = canonical_definition("CHECK (((s)::text <> ALL ((ARRAY['b'::text, 'a'::text])::text[])))")
    assert left == canonical_definition("CHECK (((s)::text <> ALL ((ARRAY['a'::text, 'b'::text])::text[])))")


def test_commas_inside_function_calls_do_not_split_list_items() -> None:
    swapped = canonical_definition("s = ANY (ARRAY[greatest(a, 1), least(b, 2)])")
    assert swapped != canonical_definition("s = ANY (ARRAY[greatest(a, 2), least(b, 1)])")


def test_an_array_that_is_a_value_keeps_its_order() -> None:
    assert canonical_definition("tags = ARRAY['a', 'b']") != canonical_definition("tags = ARRAY['b', 'a']")
    assert canonical_definition("(ARRAY[a, 0])[1] > 0") != canonical_definition("(ARRAY[0, a])[1] > 0")


def test_a_different_value_list_stays_different() -> None:
    assert canonical_definition("s = ANY (ARRAY['a'::text])") != canonical_definition("s = ANY (ARRAY['a'::text, 'b'::text])")


def test_grouping_is_not_touched() -> None:
    assert canonical_definition("CHECK ((a OR (b AND c)))") != canonical_definition("CHECK (((a OR b) AND c))")


def test_a_literal_that_looks_like_an_array_is_left_alone() -> None:
    definition = "CHECK ((s = ANY (ARRAY['ARRAY[b, a]'::text])))"
    assert canonical_definition(definition) == definition


def test_two_arrays_are_each_sorted() -> None:
    assert canonical_definition("s = ANY (ARRAY['b', 'a']) AND t <> ALL (ARRAY['d', 'c'])") == "s = ANY (ARRAY['a', 'b']) AND t <> ALL (ARRAY['c', 'd'])"


def test_a_quote_heavy_unclosed_array_is_handled_in_linear_time() -> None:
    assert canonical_definition("= ANY (ARRAY[" + "'" * 5000) == "= ANY (ARRAY[" + "'" * 5000

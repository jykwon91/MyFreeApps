"""The extractor's cleaning of model-written text and its reading of the reply, with no database."""
from __future__ import annotations

import pytest

from app.core.extraction_constants import EXTRACTED_MAX_DISHES, EXTRACTED_NOTES_MAX_LENGTH
from app.core.extraction_reply_error import ExtractionReplyError
from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.services.extraction.extraction_reply_parser import parse_reply
from app.services.extraction.text_cleaning import clean_model_text


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("  Al   pastor\ttacos \n", "Al pastor tacos"),
        ("a\u0000b", "ab"),
        ("zero\u200bwidth", "zerowidth"),
        ("flip\u202etext", "fliptext"),
        ("lone \ud800 surrogate", "lone surrogate"),
        ("line\r\nbreak", "line break"),
        ("\x85next", "next"),
        ("   ", None),
        ("\u0000\u200b", None),
        ("", None),
        (None, None),
        (7, None),
        (["tacos"], None),
    ],
)
def test_clean_model_text(raw: object, expected: str | None) -> None:
    assert clean_model_text(raw, 100) == expected


def test_clean_model_text_cuts_to_the_cap_without_a_trailing_space() -> None:
    assert clean_model_text("abcd efgh", 5) == "abcd"


def test_a_well_formed_reply_is_returned_as_is() -> None:
    result = parse_reply(
        {"dishes": [{"name": "Ramen", "reaction": "loved", "order_again": True}], "would_return": "fine", "notes": "Cash only."}
    )

    assert result.model_dump(mode="json") == {
        "dishes": [{"name": "Ramen", "reaction": "loved", "order_again": True}],
        "would_return": "fine",
        "notes": "Cash only.",
    }


def test_missing_optional_fields_are_null() -> None:
    result = parse_reply({"dishes": [{"name": "Ramen"}]})

    assert result.model_dump(mode="json") == {
        "dishes": [{"name": "Ramen", "reaction": None, "order_again": None}],
        "would_return": None,
        "notes": None,
    }


@pytest.mark.parametrize("value", ["LOVED", "love", "", 1, True, ["loved"], {"a": 1}, None])
def test_a_reaction_outside_the_three_is_null(value: object) -> None:
    result = parse_reply({"dishes": [{"name": "Ramen", "reaction": value}], "would_return": value})

    assert result.dishes[0].reaction is None
    assert result.would_return is None


@pytest.mark.parametrize("value", ["true", "yes", 1, 0, None, "false"])
def test_order_again_is_only_ever_a_real_boolean(value: object) -> None:
    assert parse_reply({"dishes": [{"name": "Ramen", "order_again": value}]}).dishes[0].order_again is None


def test_entries_that_are_not_dishes_are_dropped() -> None:
    result = parse_reply({"dishes": ["Ramen", None, 3, [], {"name": ""}, {"name": None}, {"reaction": "loved"}, {"name": "Gyoza"}]})

    assert [dish.name for dish in result.dishes] == ["Gyoza"]


def test_the_dishes_and_their_names_and_notes_are_capped() -> None:
    result = parse_reply(
        {
            "dishes": [{"name": "n" * (DISH_NAME_MAX_LENGTH + 50)}] + [{"name": f"d{number}"} for number in range(40)],
            "notes": "w " * EXTRACTED_NOTES_MAX_LENGTH,
        }
    )

    assert len(result.dishes) == EXTRACTED_MAX_DISHES
    assert len(result.dishes[0].name) == DISH_NAME_MAX_LENGTH
    assert result.notes is not None
    assert len(result.notes) <= EXTRACTED_NOTES_MAX_LENGTH


@pytest.mark.parametrize("data", [None, "dishes", 3, [], [{"name": "Ramen"}], {}, {"dishes": None}, {"dishes": {"name": "Ramen"}}, {"dishes": "Ramen"}])
def test_a_reply_without_a_dishes_list_is_refused(data: object) -> None:
    with pytest.raises(ExtractionReplyError):
        parse_reply(data)

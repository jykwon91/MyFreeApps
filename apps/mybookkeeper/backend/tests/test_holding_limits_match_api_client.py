"""The phone and the website refuse a holding the server would, with the limits the server states.

The limits are decided on the server (``app/core/investment_enums.py``); the
api-client repeats them (``constants/securityTypes.ts``) so the form can say so
beside the field instead of the server answering 422.
"""
import re
from pathlib import Path

from app.core.investment_enums import (
    MANUAL_MAX_PRICE,
    MANUAL_MAX_QUANTITY,
    PRICE_SCALE,
    QUANTITY_SCALE,
    SECURITY_NAME_MAX_LENGTH,
    SECURITY_TYPES,
    TICKER_MAX_LENGTH,
)
from app.schemas.investments.holding_field_rules import _TICKER_PATTERN

SECURITY_CONSTANTS = Path(__file__).parents[2] / "api-client" / "src" / "constants" / "securityTypes.ts"


def _raw_constant(name: str) -> str:
    source = SECURITY_CONSTANTS.read_text(encoding="utf-8")
    found = re.search(rf"export const {name} = ([^;]+);", source)
    assert found, f"{SECURITY_CONSTANTS.name} no longer exports {name}; update this test."
    return found.group(1)


def _constant(name: str) -> str:
    """A number as written in the constants file, without its ``_`` digit separators."""
    return _raw_constant(name).replace("_", "")


def test_the_longest_ticker_and_name_match() -> None:
    assert int(_constant("HOLDING_TICKER_MAX_LENGTH")) == TICKER_MAX_LENGTH
    assert int(_constant("HOLDING_NAME_MAX_LENGTH")) == SECURITY_NAME_MAX_LENGTH


def test_the_most_decimals_of_a_share_count_and_a_price_match() -> None:
    assert int(_constant("HOLDING_QUANTITY_MAX_DECIMALS")) == QUANTITY_SCALE
    assert int(_constant("HOLDING_PRICE_MAX_DECIMALS")) == PRICE_SCALE


def test_the_most_shares_and_the_highest_price_match() -> None:
    assert int(_constant("HOLDING_MAX_QUANTITY")) == MANUAL_MAX_QUANTITY
    assert int(_constant("HOLDING_MAX_PRICE")) == MANUAL_MAX_PRICE


def test_the_ticker_pattern_names_the_longest_ticker() -> None:
    assert re.search(rf"\{{1,{TICKER_MAX_LENGTH}\}}", _raw_constant("HOLDING_TICKER_PATTERN"))


def test_the_ticker_pattern_allows_the_same_characters() -> None:
    allowed = re.compile(r"\[([^\]]+)\]")
    web = allowed.search(_raw_constant("HOLDING_TICKER_PATTERN"))
    server = allowed.search(_TICKER_PATTERN.pattern)
    assert web and server, "a ticker pattern no longer has a [...] character class; update this test."
    assert web.group(1) == server.group(1)


def test_the_security_types_match_in_order() -> None:
    source = SECURITY_CONSTANTS.read_text(encoding="utf-8")
    listed = re.search(r"export const SECURITY_TYPES = \[(.*?)\] as const;", source, re.DOTALL)
    assert listed, "securityTypes.ts no longer exports SECURITY_TYPES; update this test."
    assert tuple(re.findall(r'"([a-z_]+)"', listed.group(1))) == SECURITY_TYPES

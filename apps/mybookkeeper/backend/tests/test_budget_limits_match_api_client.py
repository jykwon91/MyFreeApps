"""The phone refuses an amount or month the server would, with the limits the server states.

The limits are decided on the server (``app/core/budget_constants.py``); the
api-client repeats them (``constants/budget.ts``) so the phone can say so in
dollars and stop at the last month the server answers for.
"""
import re
from pathlib import Path

from app.core.budget_constants import BUDGET_AMOUNT_MAX_CENTS, MONTH_MAX_YEAR, MONTH_MIN_YEAR

BUDGET_CONSTANTS = Path(__file__).parents[2] / "api-client" / "src" / "constants" / "budget.ts"


def _constant(name: str) -> str:
    source = BUDGET_CONSTANTS.read_text(encoding="utf-8")
    found = re.search(rf"export const {name} = ([^;]+);", source)
    assert found, f"{BUDGET_CONSTANTS.name} no longer exports {name}; update this test."
    return found.group(1).replace("_", "").strip('"')


def test_the_most_a_budget_may_be_matches() -> None:
    assert int(_constant("BUDGET_AMOUNT_MAX_CENTS")) == BUDGET_AMOUNT_MAX_CENTS


def test_the_first_and_last_month_match() -> None:
    assert _constant("BUDGET_FIRST_MONTH") == f"{MONTH_MIN_YEAR}-01"
    assert _constant("BUDGET_LAST_MONTH") == f"{MONTH_MAX_YEAR}-12"

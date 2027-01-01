"""The lists an account gets on first use: Unsorted plus the owner's five.

The descriptions go into the categorizer prompt, so they say what belongs on each list.
"""
from typing import Final

from app.core.list_kind import ListKind
from app.core.starter_list import StarterList

UNSORTED_LIST_NAME: Final = "Unsorted"

STARTER_LISTS: Final[tuple[StarterList, ...]] = (
    StarterList(
        name=UNSORTED_LIST_NAME,
        kind=ListKind.PLAIN,
        description="Notes the categorizer could not place yet. Never chosen when another list fits.",
        sort_order=0,
        is_system=True,
    ),
    StarterList(
        name="Car camping ideas",
        kind=ListKind.PLAIN,
        description="Car camping: campsites and spots to visit, gear to buy or pack, camp meals, trip ideas.",
        sort_order=1,
    ),
    StarterList(
        name="App ideas",
        kind=ListKind.PLAIN,
        description="Ideas for apps, products, features or side projects to build.",
        sort_order=2,
    ),
    StarterList(
        name="Software engineering solutions",
        kind=ListKind.PLAIN,
        description=(
            "Software engineering know-how: fixes for bugs, commands, code snippets, "
            "techniques, tools and patterns worth remembering."
        ),
        sort_order=3,
    ),
    StarterList(
        name="To watch and listen",
        kind=ListKind.CONSUME,
        description="Movies, TV shows, podcasts and other things to watch or listen to.",
        sort_order=4,
    ),
    StarterList(
        name="Groceries",
        kind=ListKind.CHECKLIST,
        description="Food and household items to buy at the grocery store.",
        sort_order=5,
    ),
)

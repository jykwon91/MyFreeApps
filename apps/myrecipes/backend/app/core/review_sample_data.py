"""Neutral sample data for a review account: two made-up recipes.

Fixed ids, so running ``create-review-user`` again adds nothing. They are stored private (a recipe's
default), so only the review account reads them; the content is plain and invented all the same.
"""
import uuid
from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True)
class ReviewSampleRecipe:
    recipe_id: uuid.UUID
    version_id: uuid.UUID
    title: str
    description: str
    servings: str
    prep_minutes: int
    cook_minutes: int
    ingredients: tuple[tuple[str, float, str], ...]
    steps: tuple[str, ...]


REVIEW_SAMPLE_RECIPES: Final = (
    ReviewSampleRecipe(
        recipe_id=uuid.UUID("7c2e9a10-f001-4b6f-9a10-7e3c2f1b0001"),
        version_id=uuid.UUID("7c2e9a10-f101-4b6f-9a10-7e3c2f1b0001"),
        title="Sample Pancakes",
        description="A sample recipe for trying out the app.",
        servings="4",
        prep_minutes=10,
        cook_minutes=15,
        ingredients=(("Flour", 1.5, "cup"), ("Milk", 1.25, "cup"), ("Egg", 1, "")),
        steps=("Whisk everything together.", "Cook spoonfuls on a hot pan until golden on both sides."),
    ),
    ReviewSampleRecipe(
        recipe_id=uuid.UUID("7c2e9a10-f002-4b6f-9a10-7e3c2f1b0002"),
        version_id=uuid.UUID("7c2e9a10-f102-4b6f-9a10-7e3c2f1b0002"),
        title="Sample Tomato Salad",
        description="Another sample recipe.",
        servings="2",
        prep_minutes=5,
        cook_minutes=0,
        ingredients=(("Tomato", 2, ""), ("Olive oil", 1, "tbsp"), ("Salt", 1, "pinch")),
        steps=("Slice the tomatoes.", "Dress with the oil and salt."),
    ),
)

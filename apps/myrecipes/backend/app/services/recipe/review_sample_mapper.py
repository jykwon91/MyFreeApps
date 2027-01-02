"""Builds the rows of a review account's sample recipes from ``core.review_sample_data``."""
import uuid
from decimal import Decimal

from app.core.review_sample_data import ReviewSampleRecipe
from app.models.recipe.recipe import Recipe
from app.models.recipe.recipe_ingredient import RecipeIngredient
from app.models.recipe.recipe_step import RecipeStep
from app.models.recipe.recipe_version import RecipeVersion


def sample_recipe(user_id: uuid.UUID, sample: ReviewSampleRecipe) -> Recipe:
    return Recipe(id=sample.recipe_id, user_id=user_id, title=sample.title, description=sample.description)


def sample_version(user_id: uuid.UUID, sample: ReviewSampleRecipe) -> RecipeVersion:
    return RecipeVersion(
        id=sample.version_id,
        recipe_id=sample.recipe_id,
        user_id=user_id,
        version_number=1,
        parent_version_id=None,
        servings=sample.servings,
        prep_minutes=sample.prep_minutes,
        cook_minutes=sample.cook_minutes,
    )


def sample_ingredients(sample: ReviewSampleRecipe) -> list[RecipeIngredient]:
    return [
        RecipeIngredient(
            version_id=sample.version_id,
            lineage_key=uuid.uuid5(sample.version_id, name),
            position=position,
            name=name,
            quantity=Decimal(str(quantity)),
            unit=unit or None,
        )
        for position, (name, quantity, unit) in enumerate(sample.ingredients, start=1)
    ]


def sample_steps(sample: ReviewSampleRecipe) -> list[RecipeStep]:
    return [
        RecipeStep(version_id=sample.version_id, position=position, instruction=instruction)
        for position, instruction in enumerate(sample.steps, start=1)
    ]

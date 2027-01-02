"""Pydantic schemas for the Recipe entity (requests + list/detail responses)."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.recipe_content_limits import RECIPE_INGREDIENTS_MAX, RECIPE_STEPS_MAX
from app.core.recipe_visibility import VISIBILITY_PRIVATE, RecipeVisibility

from app.schemas.recipe.version_schemas import (
    RECIPE_MINUTES_MAX,
    IngredientInput,
    StepInput,
    VersionResponse,
)


class RecipeCreateRequest(BaseModel):
    """Create a recipe together with its first version (v1) in one call."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    source: str | None = Field(default=None, max_length=1000)
    visibility: RecipeVisibility = VISIBILITY_PRIVATE
    servings: str | None = Field(default=None, max_length=50)
    prep_minutes: int | None = Field(default=None, ge=0, le=RECIPE_MINUTES_MAX)
    cook_minutes: int | None = Field(default=None, ge=0, le=RECIPE_MINUTES_MAX)
    ingredients: list[IngredientInput] = Field(min_length=1, max_length=RECIPE_INGREDIENTS_MAX)
    steps: list[StepInput] = Field(min_length=1, max_length=RECIPE_STEPS_MAX)


class RecipeUpdateRequest(BaseModel):
    """Patch recipe-level metadata only.

    Ingredients/steps never change in place — that's what a tweak (a new
    version) is for. This endpoint only edits the recipe's title/description/
    source.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # Omitting the title leaves it unchanged; the column is NOT NULL, so an
    # explicit null is rejected below rather than reaching the database.
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    source: str | None = Field(default=None, max_length=1000)
    visibility: RecipeVisibility | None = None

    @model_validator(mode="after")
    def _title_cannot_be_cleared(self) -> RecipeUpdateRequest:
        if "title" in self.model_fields_set and self.title is None:
            raise ValueError("title cannot be null; omit it to leave the title unchanged")
        if "visibility" in self.model_fields_set and self.visibility is None:
            raise ValueError("visibility cannot be null; omit it to leave the visibility unchanged")
        return self


class RecipeSummary(BaseModel):
    """List-view recipe: identity + rollups, no version bodies.

    Public-read safe: the owner's ``user_id`` is never exposed. Instead the
    server computes ``is_owner`` (against the OPTIONAL current viewer) and
    surfaces the owner's public ``owner_display_name``. Cook-log rollups
    (``best_rating`` / ``last_cooked_at``) are private — the service leaves
    them ``None`` for any viewer who does not own the recipe.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None = None
    source: str | None = None
    created_at: datetime
    updated_at: datetime
    version_count: int = 0
    latest_version_number: int | None = None
    is_owner: bool = False
    visibility: RecipeVisibility = VISIBILITY_PRIVATE
    owner_display_name: str = ""
    best_rating: int | None = None
    last_cooked_at: datetime | None = None


class RecipeDetailResponse(RecipeSummary):
    """Detail-view recipe: the summary plus the full latest version."""

    latest_version: VersionResponse | None = None

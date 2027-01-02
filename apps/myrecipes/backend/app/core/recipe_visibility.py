"""Who may read a recipe: its owner always; everyone else only when it is ``public``."""
from typing import Literal

RecipeVisibility = Literal["private", "public"]

VISIBILITY_PRIVATE: RecipeVisibility = "private"
VISIBILITY_PUBLIC: RecipeVisibility = "public"

/** Copy for the phone's recipe list and its cards. */
export const RECIPES_MESSAGES = {
  noRating: "No rating",
} as const;

/** The header of one recipe's screen, and of its "can't find that" state. */
export const RECIPE_SCREEN_TITLE = "Recipe";

/** How many stars a rating is out of. */
export const MAX_STARS = 5;

export const FILLED_STAR = "★";
export const EMPTY_STAR = "☆";
/** Shown in place of the stars for a recipe that has no rating yet, as the website does. */
export const NO_RATING_DASH = "—";

/** The Recipes tab when nobody is signed in: the phone lists only the signed-in user's own recipes. */
export const RECIPES_SIGNED_OUT = {
  heading: "Sign in to see your recipes",
  body: "Your recipes are private to you until you choose to share one. Sign in to see them.",
} as const;

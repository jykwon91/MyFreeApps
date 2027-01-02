/** What editing a recipe's details and deleting it say, worded the same on web and phone. */
export const RECIPE_MANAGE_MESSAGES = {
  editTitle: "Edit recipe details",
  editIntro: "Change the title, description, source, or who can read it. To change ingredients or steps, make a tweak instead.",
  updated: "Recipe updated.",
  couldntCreate: "Couldn't create this recipe — please try again.",
  couldntUpdate: "Couldn't save those changes — please try again.",
  deleteTitle: "Delete this recipe?",
  deleteBody: "This removes the recipe and its whole version history from your list. This can't be undone here.",
  deleteConfirm: "Delete recipe",
  deleted: "Recipe deleted.",
  couldntDelete: "Couldn't delete this recipe — please try again.",
  gone: "This recipe was already deleted.",
} as const;

/** Which part of the route the shopping list covers: from your skill on, or all of it. */
export const SHOPPING_SCOPE = { mine: "mine", all: "all" } as const;
export type ShoppingScope = (typeof SHOPPING_SCOPE)[keyof typeof SHOPPING_SCOPE];

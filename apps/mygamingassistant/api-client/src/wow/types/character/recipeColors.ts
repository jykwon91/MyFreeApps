/** Blizzard's recipe id → [yellow, grey] skill, for every recipe the crafting files colour (two numbers each; the generator's test holds it to that). */
export type RecipeColors = Readonly<Record<string, readonly number[]>>;

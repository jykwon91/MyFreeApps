/** Skill line → Blizzard's `[recipe id, name]` for every recipe (`scripts/wow_profession_recipes/build.py`). */
export type ProfessionRecipeList = Readonly<Record<string, readonly (readonly [number, string])[]>>;

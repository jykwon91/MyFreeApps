import { describe, expect, it } from "vitest";
import { recipeSpellIn } from "../wow/lib/character/recipeSpellIn";

describe("recipeSpellIn", () => {
  const spells = { "2359": 2963 };

  it("is the spell behind a recipe id in the map", () => {
    expect(recipeSpellIn(spells, 2359)).toBe(2963);
  });

  it("is null for an id the map doesn't have", () => {
    expect(recipeSpellIn(spells, 1)).toBeNull();
  });
});

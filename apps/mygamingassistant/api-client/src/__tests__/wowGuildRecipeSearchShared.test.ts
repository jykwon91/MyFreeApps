import { CANCELED_ERROR_NAME } from "@platform/core/constants/cancelledRequests";
import { CanceledError } from "axios";
import { describe, expect, it } from "vitest";
import { RECIPE_RATE_MAX_WAIT_SECONDS, RECIPE_RATE_WINDOW_SECONDS, RECIPE_SEARCH_COPY } from "../wow/data/guild/recipeSearchConfig";
import { PROFESSION_SKILL_LINES } from "../wow/data/professions/professionSkillLines";
import { professionGuideHref, professionHref } from "../wow/lib/character/characterProfessions";
import { crafterSkill, crafterSkillSpoken, recipeSearchAnnouncement } from "../wow/lib/guild/guildRecipes";
import { characterHref } from "../wow/lib/character/characterSlug";
import { guildRecipeEntryForSpell } from "../wow/lib/guild/guildRecipeEntryForSpell";
import { guildRecipeSearchError } from "../wow/lib/guild/guildRecipeSearchError";
import { recipeSearchWaitMessage, recipeSearchWaitSeconds, recipeSearchWaitText } from "../wow/lib/guild/recipeSearchWait";
import { recipeEntryLookup } from "../wow/lib/recipes/recipeEntryLookup";
import type { RecipeEntry } from "../wow/types/recipes/recipeEntry";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const failure = (status: number, headers: Record<string, string> = {}) => ({ response: { status, data: { detail: "no" }, headers } });

describe("a failed recipe search", () => {
  it("carries the status, the body and the Retry-After the shared base query leaves out", () => {
    expect(guildRecipeSearchError(failure(429, { "retry-after": "42" }), NOW)).toEqual({ status: 429, data: { detail: "no" }, retryAfterSeconds: 42 });
  });

  it("reads a Retry-After that is a date, from the clock it was given", () => {
    const error = guildRecipeSearchError(failure(429, { "retry-after": new Date(NOW + 30_000).toUTCString() }), NOW);
    expect(error.retryAfterSeconds).toBe(30);
  });

  it("is named as a cancelled request when the search was called off, so it is not shown as a failure", () => {
    expect(guildRecipeSearchError(new CanceledError("canceled"), NOW)).toEqual({ name: CANCELED_ERROR_NAME, status: undefined, data: "canceled", retryAfterSeconds: null });
  });

  it("has no wait to name when the server named none, and no status when nothing answered", () => {
    expect(guildRecipeSearchError(failure(502), NOW)).toEqual({ status: 502, data: { detail: "no" }, retryAfterSeconds: null });
    expect(guildRecipeSearchError(new Error("Network Error"), NOW)).toEqual({ status: undefined, data: "Network Error", retryAfterSeconds: null });
  });
});

describe("how long a 429 holds searches back", () => {
  it.each([
    [{ status: 429, data: null, retryAfterSeconds: 42 }, 42],
    [{ status: 429, data: null, retryAfterSeconds: 4.2 }, 5],
    [{ status: 429, data: null, retryAfterSeconds: null }, RECIPE_RATE_WINDOW_SECONDS],
    [{ status: 429, data: null }, RECIPE_RATE_WINDOW_SECONDS],
    [{ status: 429, data: null, retryAfterSeconds: 0 }, 1],
    [{ status: 429, data: null, retryAfterSeconds: -5 }, RECIPE_RATE_WINDOW_SECONDS],
    [{ status: 429, data: null, retryAfterSeconds: 0.2 }, 1],
    [{ status: 429, data: null, retryAfterSeconds: 86_400 }, RECIPE_RATE_MAX_WAIT_SECONDS],
    [{ status: 502, data: null, retryAfterSeconds: 42 }, null],
    [{ status: undefined, data: "no" }, null],
    [undefined, null],
  ])("%j holds them %s seconds", (error, seconds) => {
    expect(recipeSearchWaitSeconds(error)).toBe(seconds);
  });

  it.each([
    [1, "1 second"],
    [999, "1 second"],
    [1_001, "2 seconds"],
    [42_000, "42 seconds"],
    [60_000, "60 seconds"],
    [60_001, "2 minutes"],
    [120_000, "2 minutes"],
    [0, "1 second"],
  ])("says %s ms as %s", (ms, text) => {
    expect(recipeSearchWaitText(ms)).toBe(text);
  });

  it("puts the wait in the sentence, without blaming the reader", () => {
    expect(recipeSearchWaitMessage(30_000)).toBe("Lots of searches from your network right now. Searching again in 30 seconds.");
  });
});

describe("a crafter's skill", () => {
  it.each([
    [{ skill: 148, max_skill: 225 }, "148 / 225", "148 of 225"],
    [{ skill: 300, max_skill: null }, "300", "300"],
    [{ skill: null, max_skill: 300 }, null, null],
    [{ skill: null, max_skill: null }, null, null],
  ])("%j reads %s, and aloud %s", (crafter, shown, spoken) => {
    expect(crafterSkill(crafter)).toBe(shown);
    expect(crafterSkillSpoken(crafter)).toBe(spoken);
  });
});

describe("what a settled search says aloud", () => {
  it("is the count, or that nothing matched in few words", () => {
    const crafter = { slug: "test-character-1", name: "Test", surname: "Character 1", class_name: null, skill: null, max_skill: null };
    const recipe = { id: 1, name: "Test Recipe", profession_id: PROFESSION_SKILL_LINES.tailoring, crafters: [crafter] };
    expect(recipeSearchAnnouncement({ query: "test", recipes: [recipe], truncated: false })).toBe('1 recipe matching "test"');
    expect(recipeSearchAnnouncement({ query: "test", recipes: [recipe, { ...recipe, id: 2 }], truncated: true })).toBe('First 2 recipes matching "test" — type more of the name to narrow it down');
    expect(recipeSearchAnnouncement({ query: "zzz", recipes: [], truncated: false })).toBe(RECIPE_SEARCH_COPY.noneShort("zzz"));
  });
});

describe("the profession's guide link", () => {
  it("names the profession, and the skill link is the same with the skill added", () => {
    expect(professionHref("tailoring")).toBe("/wow-forever/professions?p=tailoring");
    expect(professionGuideHref("tailoring", 148)).toBe(`${professionHref("tailoring")}&skill=148`);
    expect(professionGuideHref("mining", 148)).toBe(professionHref("mining"));
  });
});

describe("the recipe data behind a guild recipe", () => {
  const entry = { key: "tailoring:2963", profession: "tailoring", name: "Bolt of Linen Cloth" } as unknown as RecipeEntry;
  const other = { key: "tailoring:1", profession: "tailoring", name: "Linen Belt" } as unknown as RecipeEntry;
  const lookup = recipeEntryLookup([entry, other]);
  const recipe = { name: "Bolt of Linen Cloth", profession_id: PROFESSION_SKILL_LINES.tailoring };

  it("is found by its spell, else by its name in its profession", () => {
    expect(guildRecipeEntryForSpell(recipe, 2963, lookup)).toBe(entry);
    expect(guildRecipeEntryForSpell(recipe, null, lookup)).toBe(entry);
    expect(guildRecipeEntryForSpell({ ...recipe, name: "Linen Belt" }, 1, lookup)).toBe(other);
    expect(guildRecipeEntryForSpell({ ...recipe, name: "Not A Recipe" }, 77, lookup)).toBeNull();
  });

  it("is not looked for in a profession the Recipes screen has no recipes for", () => {
    expect(guildRecipeEntryForSpell({ ...recipe, profession_id: PROFESSION_SKILL_LINES.mining }, 2963, lookup)).toBeNull();
  });
});

describe("a character's page", () => {
  it("is the character page with their slug", () => {
    expect(characterHref("test-character-1")).toBe("/wow-forever/character/test-character-1");
  });
});

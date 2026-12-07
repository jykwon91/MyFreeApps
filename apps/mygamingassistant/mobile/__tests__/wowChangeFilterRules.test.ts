import { CHANGE_CATEGORIES } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { CHANGE_FILTER_KIND } from "../src/constants/wowChanges";
import { changeFilterChips, hasClassFilter, withoutChangeFilter } from "../src/utils/changeFilterChips";
import { clearChangesLabel } from "../src/utils/clearChangesLabel";

const BASE: ChangeFilters = { category: "talents", classId: null, query: "", sinceLastBuild: false };

describe("the class filter's one rule", () => {
  it.each(CHANGE_CATEGORIES)("%s: the class shows as a chip, counts, and gets a sheet row only where rows carry classes", (category) => {
    const filters = { ...BASE, category, classId: "mage" as const };
    const tagged = hasClassFilter(category);
    expect(changeFilterChips(filters).some((chip) => chip.kind === CHANGE_FILTER_KIND.classId)).toBe(tagged);
    expect(changeFilterChips(filters)).toHaveLength(tagged ? 1 : 0);
  });

  it("is on for talents, class spells and items only", () => {
    expect(CHANGE_CATEGORIES.filter(hasClassFilter)).toEqual(["talents", "spells", "items"]);
  });
});

describe("the filters in use", () => {
  it("names the class and the since switch, and nothing for the search or category", () => {
    const chips = changeFilterChips({ category: "items", classId: "rogue", query: "dagger", sinceLastBuild: true });
    expect(chips.map((chip) => chip.label)).toEqual(["Rogue", "Since last build"]);
  });

  it("removes each chip's filter", () => {
    const filters: ChangeFilters = { category: "spells", classId: "mage", query: "", sinceLastBuild: true };
    let left = filters;
    for (const chip of changeFilterChips(filters)) left = { ...left, ...withoutChangeFilter(chip) };
    expect(changeFilterChips(left)).toEqual([]);
    expect(left.category).toBe("spells");
  });
});

describe("what clearing would drop", () => {
  it("names the search, the filters or both, and nothing when neither is on", () => {
    expect(clearChangesLabel(true, true)).toBe("Clear search and filters");
    expect(clearChangesLabel(true, false)).toBe("Clear search");
    expect(clearChangesLabel(false, true)).toBe("Clear filters");
    expect(clearChangesLabel(false, false)).toBeNull();
  });
});

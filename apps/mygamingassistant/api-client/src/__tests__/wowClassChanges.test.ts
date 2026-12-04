import { describe, expect, it } from "vitest";
import { CHANGE_SHARD_FILES } from "../wow/data/changes/changeFiles";
import { CHANGE_INDEX } from "../wow/data/changes/changeIndex";
import { CLASS_CHANGE_CATEGORIES } from "../wow/data/changes/classChangeCategories";
import { loadChangeCategory } from "../wow/lib/changes/loadChangeCategory";
import { loadClassChangeCategory } from "../wow/lib/changes/loadClassChangeCategory";

describe("the class pages' talent and spell changes", () => {
  it.each(CLASS_CHANGE_CATEGORIES)("have no item icon in %s, so they never need the item icon map", async (category) => {
    const files = await Promise.all(CHANGE_INDEX.shards[category].map((path) => CHANGE_SHARD_FILES[`./${path}`]()));
    const entries = files.flatMap((file) => file.entries);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.filter((entry) => entry.icon?.[0] === "item")).toEqual([]);
  });

  it.each(CLASS_CHANGE_CATEGORIES)("are the same rows the Changes page shows for %s, loaded once", async (category) => {
    expect(await loadChangeCategory(category)).toBe(await loadClassChangeCategory(category));
  });

  it("keeps item icons on the Changes page", async () => {
    const items = await loadChangeCategory("items");
    expect(items.some((entry) => entry.icon !== null)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { CHANGES_COPY, changesNote } from "../wow/data/changes/changesCopy";
import { CHANGE_INDEX } from "../wow/data/changes/changeIndex";
import { changeCategoryOptions } from "../wow/lib/changes/changeCategoryOptions";
import { changeClassNames } from "../wow/lib/changes/changeClassNames";
import { changeCountText } from "../wow/lib/changes/changeCountText";

describe("the category options", () => {
  it("list every category in the page's order, each with its changed and new rows added up", () => {
    const options = changeCategoryOptions(CHANGE_INDEX.counts);
    expect(options.map((option) => option.id)).toEqual(["talents", "spells", "items", "quests", "zones"]);
    const items = options.find((option) => option.id === "items")!;
    const { changed, new: added } = CHANGE_INDEX.counts.items;
    expect(items.total).toBe(changed + added);
    expect(items.label).toBe(`Items (${(changed + added).toLocaleString()})`);
  });
});

describe("the count line", () => {
  it("says one change, or the total with thousands separators", () => {
    expect(changeCountText(1)).toBe("1 change");
    expect(changeCountText(6396)).toBe(`${(6396).toLocaleString()} changes`);
  });

  it("adds how many show when only some do", () => {
    expect(changeCountText(120, 50)).toBe("120 changes · showing 50");
    expect(changeCountText(30, 50)).toBe("30 changes");
  });
});

describe("a row's class names", () => {
  it("joins the class names, and keeps an id it can't name", () => {
    expect(changeClassNames(["mage", "warlock"])).toBe("Mage, Warlock");
    expect(changeClassNames([])).toBe("");
  });
});

describe("the page's words", () => {
  it("names the not-there mark and the empty list", () => {
    expect(CHANGES_COPY.notThere).toBe("—");
    expect(CHANGES_COPY.empty).toBe("No changes match these filters.");
    expect(CHANGES_COPY.loadError("Items")).toBe("Couldn't load the items changes.");
  });

  it("writes the note from the index: the builds, and a gap only when there is one", () => {
    const { intro, points } = changesNote(CHANGE_INDEX);
    expect(intro).toContain(`build ${CHANGE_INDEX.build}`);
    expect(intro).toContain(`build ${CHANGE_INDEX.classicBuild}`);
    expect(points).toHaveLength(4);
    expect(points[0]).toContain(CHANGE_INDEX.gaps.itemsUnlisted.toLocaleString());
    const none = changesNote({ ...CHANGE_INDEX, gaps: { ...CHANGE_INDEX.gaps, itemsUnlisted: 0, spellsIncomplete: 0, questsUnnamed: 0 } });
    expect(none.points[0]).not.toMatch(/other new items/);
  });

  it("words the since switch and its absence", () => {
    expect(CHANGES_COPY.sinceLabel("1.2.3")).toBe("Only what changed since build 1.2.3");
    expect(CHANGES_COPY.sinceNote).toMatch(/after the next game-data refresh/);
  });
});

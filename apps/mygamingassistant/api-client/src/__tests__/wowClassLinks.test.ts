import { describe, expect, it } from "vitest";
import { findClass } from "../wow/data/classes";
import { classChangesHref } from "../wow/lib/changes/classChangesHref";
import { classToolLinks } from "../wow/lib/classes/classToolLinks";

const hrefs = (classId: string) => classToolLinks(findClass(classId)!).map((link) => link.href);

describe("a class page's links", () => {
  it("points at the class's pages, with the downrank calculator for casters and healers", () => {
    expect(hrefs("mage")).toEqual([
      "/wow-forever/spellbook/mage",
      "/wow-forever/talents/mage",
      "/wow-forever/macros?class=mage",
      "/wow-forever/downrank?class=mage",
      "/wow-forever/map",
      "/wow-forever/changes?cat=spells&class=mage",
      "/wow-forever/changes?cat=talents&class=mage",
    ]);
    expect(hrefs("rogue").filter((href) => href.startsWith("/wow-forever/downrank"))).toEqual([]);
  });

  it("filters the Changes page to the class, with or without a category", () => {
    expect(classChangesHref("druid")).toBe("/wow-forever/changes?class=druid");
    expect(classChangesHref("druid", "spells")).toBe("/wow-forever/changes?cat=spells&class=druid");
  });
});

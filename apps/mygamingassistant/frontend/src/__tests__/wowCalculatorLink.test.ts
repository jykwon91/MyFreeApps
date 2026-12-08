/** The character sheet's "Open in the talent calculator" link: its shape is fixed (bookmarks and shared links use it). */
import { describe, expect, it } from "vitest";
import { calculatorLink, characterTalentSet } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import { talentTreesFixture } from "@/test/talentTreesFixture";

const TREES = talentTreesFixture();
const picks = [{ id: 10, rank: 5 }, { id: 12, rank: 3 }];

describe("calculatorLink", () => {
  it("is the class page with the build, and the level only below 60", () => {
    const set = characterTalentSet(TREES, picks);
    expect(calculatorLink("mage", TREES, set, 60)).toEqual({ kind: "link", href: "/wow-forever/talents/mage?b=2-503--" });
    expect(calculatorLink("mage", TREES, set, 40)).toEqual({ kind: "link", href: "/wow-forever/talents/mage?b=2-503--&lvl=40" });
  });

  it("is no link without points", () => {
    expect(calculatorLink("mage", TREES, characterTalentSet(TREES, []), 60)).toEqual({ kind: "none", reason: null });
  });
});

import { effectiveUtilities, isLoadoutExcludingAll, loadoutKey, parseLoadout, toggledLoadout } from "../src/utils/loadout";

describe("loadoutKey", () => {
  it("is the website's name for a game's loadout on one side", () => {
    expect(loadoutKey("cs2", "side_a")).toBe("mga.loadout.cs2.side_a");
    expect(loadoutKey("valorant", "any")).toBe("mga.loadout.valorant.any");
  });
});

describe("parseLoadout", () => {
  it("reads the saved list of slugs, once each", () => {
    expect(parseLoadout('["smoke","flash","smoke"]')).toEqual(["smoke", "flash"]);
  });

  it("keeps only the text, so a mangled list can't put anything else in the filter", () => {
    expect(parseLoadout('["smoke", 3, null, {"a":1}]')).toEqual(["smoke"]);
  });

  it("is no loadout when nothing is saved or what is saved isn't a list", () => {
    expect(parseLoadout(null)).toEqual([]);
    expect(parseLoadout("")).toEqual([]);
    expect(parseLoadout("not json")).toEqual([]);
    expect(parseLoadout('{"smoke":true}')).toEqual([]);
  });
});

describe("toggledLoadout", () => {
  it("adds a utility after the others, and takes one out that is in", () => {
    expect(toggledLoadout(["smoke"], "flash")).toEqual(["smoke", "flash"]);
    expect(toggledLoadout(["smoke", "flash"], "smoke")).toEqual(["flash"]);
  });
});

describe("effectiveUtilities", () => {
  it("is the chips alone when there is no loadout, the loadout alone when no chip is picked, and neither when neither is", () => {
    expect(effectiveUtilities([], ["flash"])).toEqual(["flash"]);
    expect(effectiveUtilities(["smoke", "flash"], [])).toEqual(["smoke", "flash"]);
    expect(effectiveUtilities([], [])).toEqual([]);
  });

  it("is what both allow, when both are set", () => {
    expect(effectiveUtilities(["smoke", "flash"], ["flash", "molotov"])).toEqual(["flash"]);
  });
});

describe("isLoadoutExcludingAll", () => {
  it("is true only when both are set and share nothing, since an empty list would otherwise ask the server for everything", () => {
    expect(isLoadoutExcludingAll(["smoke"], ["flash"])).toBe(true);
    expect(isLoadoutExcludingAll(["smoke"], ["smoke"])).toBe(false);
    expect(isLoadoutExcludingAll(["smoke"], [])).toBe(false);
    expect(isLoadoutExcludingAll([], ["flash"])).toBe(false);
    expect(isLoadoutExcludingAll([], [])).toBe(false);
  });
});

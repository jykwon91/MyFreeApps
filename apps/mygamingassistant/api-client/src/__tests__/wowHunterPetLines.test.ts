import { describe, expect, it } from "vitest";
import { HUNTER_PETS_COPY } from "../wow/data/hunterPets/hunterPetsCopy";
import { areTeachersUnknown } from "../wow/lib/hunterPets/areTeachersUnknown";
import { countSeenBeasts } from "../wow/lib/hunterPets/countSeenBeasts";
import { areBeastDetailsUnknown, beastDetailLine, familyModifierLine } from "../wow/lib/hunterPets/formatHunterPets";
import type { TamableBeast } from "../wow/types/hunterPets/tamableBeast";

const BEAST: TamableBeast = {
  id: 1,
  name: "Durotar Tiger",
  familyId: 2,
  minLevel: 7,
  maxLevel: 8,
  attackSeconds: 1.5,
  zones: ["Durotar"],
  teaches: [],
  inClassic: true,
  seenOn: null,
};
const UNMET: TamableBeast = { ...BEAST, minLevel: null, maxLevel: null, attackSeconds: null, zones: [], inClassic: false, seenOn: "2026-11-01" };

describe("a family's modifiers", () => {
  it("are one line, with their signs", () => {
    expect(familyModifierLine({ damage: 10, armor: 0, health: -2 })).toBe("Damage +10% · Armor 0% · Health -2%");
  });
});

describe("a beast's line", () => {
  it("names the family, level and speed", () => {
    expect(beastDetailLine(BEAST, "Cat")).toBe("Cat · level 7 to 8 · attacks every 1.5 s");
  });

  it("leaves out the family when there is none to say, and what isn't known", () => {
    expect(beastDetailLine(BEAST, null)).toBe("level 7 to 8 · attacks every 1.5 s");
    expect(beastDetailLine(UNMET, null)).toBe("");
  });

  it("tells a beast nothing is known about", () => {
    expect(areBeastDetailsUnknown(UNMET)).toBe(true);
    expect(areBeastDetailsUnknown(BEAST)).toBe(false);
    expect(areBeastDetailsUnknown({ ...UNMET, zones: ["Durotar"] })).toBe(false);
  });

  it("counts the beasts our client has met", () => {
    expect(countSeenBeasts([BEAST, UNMET])).toBe(1);
  });
});

describe("a rank with no teachers", () => {
  it("is unknown only when Classic has no such ability or rank", () => {
    expect(areTeachersUnknown({ isNew: false }, { isNew: false }, [])).toBe(false);
    expect(areTeachersUnknown({ isNew: true }, { isNew: false }, [])).toBe(true);
    expect(areTeachersUnknown({ isNew: false }, { isNew: true }, [])).toBe(true);
    expect(areTeachersUnknown({ isNew: true }, { isNew: true }, [BEAST])).toBe(false);
  });
});

describe("a number of ranks", () => {
  it("is singular for one", () => {
    expect(HUNTER_PETS_COPY.rankCount(1)).toBe("1 rank");
    expect(HUNTER_PETS_COPY.rankCount(4)).toBe("4 ranks");
  });
});

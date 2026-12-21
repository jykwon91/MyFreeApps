import { describe, expect, it } from "vitest";
import { BUILDS_COPY } from "../wow/data/builds/buildsCopy";
import { DEFAULT_PLAYER_SETTINGS } from "../wow/hooks/usePlayerSettings";
import { firstSpec } from "../wow/data/classes";
import { GEAR_COPY } from "../wow/data/gear/gearCopy";
import { STAT_KEYS, STAT_LABELS } from "../wow/data/statKeys";
import { DEFAULT_GEAR_SETTINGS } from "../wow/gear/gearSettings";
import { buildPickGives, buildPickGivesLine } from "../wow/lib/builds/buildPickGives";
import { SEARCH_STAT_OPTIONS } from "../wow/data/builds/searchStatOptions";
import { gearLevelingNote, gearLevelLabel } from "../wow/lib/gear/gearItemText";
import { characterReset, followingCharacter, isOverridden, patchGearSettings } from "../wow/lib/gear/gearSettingsBase";
import type { ClientItem } from "../wow/types/clientItem";
import { FACTION } from "../wow/types/worldMap";

function item(patch: Partial<ClientItem>): ClientItem {
  return {
    id: 1,
    name: "Test Robe",
    quality: "rare",
    slot: "chest",
    itemType: "Cloth",
    itemLevel: 30,
    requiredLevel: 25,
    armor: null,
    weapon: null,
    stats: {},
    classes: null,
    damageUnknown: false,
    otherEffects: 0,
    spellPowerUnknown: false,
    randomSuffix: false,
    ...patch,
  };
}

describe("the level line under a ranked item", () => {
  it.each([
    [25, 25, false, "Req. level 25"],
    [0, 0, false, "No level requirement"],
    [25, 31, false, "Req. level 25 · get it from level 31"],
    [0, 12, false, "No level requirement · get it from level 12"],
    [25, 31, true, "Probably from about level 31"],
  ])("requires %i, available from %i, estimated %s: %s", (required, from, estimated, text) => {
    expect(gearLevelLabel(required, from, estimated)).toBe(text);
  });

  it("is what the website's footnote says about leveling, with the weighting only for a spec's own scores", () => {
    expect(gearLevelingNote(true, 0)).toBe(GEAR_COPY.levelingWeights);
    expect(gearLevelingNote(false, 0)).toBe("");
    expect(gearLevelingNote(false, 3)).toBe("3 items are left out because nothing says what level you can get them at.");
    expect(gearLevelingNote(true, 3)).toBe(`${GEAR_COPY.levelingWeights}${GEAR_COPY.unknownLevelLeftOut(3)}`);
  });
});

describe("what a ranked item gives", () => {
  it("lists the armor first, then each stat line without its Equip prefix", () => {
    const gives = buildPickGives(item({ armor: 120, stats: { stamina: 12, spell_damage: 20 } }));
    expect(gives[0]).toBe("120 Armor");
    expect(gives.length).toBeGreaterThan(1);
    expect(gives.some((line) => line.startsWith("Equip: "))).toBe(false);
  });

  it("is empty for an item with nothing", () => {
    expect(buildPickGives(item({}))).toEqual([]);
    expect(buildPickGivesLine(item({}))).toBeNull();
    expect(buildPickGivesLine(item({ armor: 120 }))).toBe("120 Armor");
  });
});

describe("the stats By stat offers", () => {
  it("is armor first, then every item stat with its label", () => {
    expect(SEARCH_STAT_OPTIONS[0]).toEqual({ value: "armor", label: BUILDS_COPY.armorOption });
    expect(SEARCH_STAT_OPTIONS.slice(1)).toEqual(STAT_KEYS.map((key) => ({ value: key, label: STAT_LABELS[key] })));
  });
});

describe("the page's words", () => {
  it("joins the priorities in order, and ends the sentence", () => {
    expect(BUILDS_COPY.looksFor(["Stamina", "Armor"])).toBe("Looks for, most important first: Stamina → Armor.");
    expect(BUILDS_COPY.giveUp("Slower kills")).toBe("What you give up: Slower kills");
  });

  it("keeps the website's straight quotes in the notes the phone shows too", () => {
    expect(BUILDS_COPY.whereToGoIntro).toContain('"Where to get it"');
    expect(BUILDS_COPY.suffixNote).toContain('"of the Bear"');
  });

  it("says a passed-over item's reason", () => {
    expect(BUILDS_COPY.passedOver("Lionheart Helm", "it's a raid drop")).toBe("Lionheart Helm ranks higher, but it's a raid drop.");
  });
});

describe("changing the gear settings", () => {
  it("gives a new class its first spec, unless the change names one", () => {
    const warlock = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock" as const, specId: "affliction" };
    expect(patchGearSettings(warlock, { classId: "mage" }).specId).toBe(firstSpec("mage"));
    expect(patchGearSettings(warlock, { classId: "mage", specId: "frost" }).specId).toBe("frost");
    expect(patchGearSettings(warlock, { includePvp: true })).toMatchObject({ classId: "warlock", specId: "affliction", includePvp: true });
    expect(patchGearSettings(warlock, { classId: "warlock" }).specId).toBe("affliction");
  });
});

describe("a selected character's own class, level and faction", () => {
  const settings = { ...DEFAULT_GEAR_SETTINGS, classId: "mage" as const, specId: "fire", level: 60, faction: FACTION.alliance };

  it("changes nothing with no character", () => {
    expect(followingCharacter(settings, { ...DEFAULT_PLAYER_SETTINGS, classId: "priest", level: 20 })).toBe(settings);
  });

  it("replaces them with the character's, and keeps the spec only for the same class", () => {
    const player = { ...DEFAULT_PLAYER_SETTINGS, characterSlug: "test-character", classId: "priest" as const, level: 20, faction: FACTION.horde };
    expect(followingCharacter(settings, player)).toMatchObject({ classId: "priest", specId: firstSpec("priest"), level: 20, faction: FACTION.horde });
    expect(followingCharacter({ ...settings, classId: "priest", specId: "holy" }, player).specId).toBe("holy");
  });
});

describe("following a character", () => {
  const base = { ...DEFAULT_GEAR_SETTINGS, classId: "mage" as const, specId: "fire", level: 40, faction: FACTION.alliance };

  it("is overridden only while following, and only by a changed class, level or faction", () => {
    expect(isOverridden(true, base, base)).toBe(false);
    expect(isOverridden(true, { ...base, level: 41 }, base)).toBe(true);
    expect(isOverridden(true, { ...base, faction: FACTION.horde }, base)).toBe(true);
    expect(isOverridden(true, { ...base, classId: "warlock", specId: "affliction" }, base)).toBe(true);
    expect(isOverridden(true, { ...base, includePvp: true }, base)).toBe(false);
    expect(isOverridden(false, { ...base, level: 41 }, base)).toBe(false);
  });

  it("resets class, spec, level and faction to the character's and keeps the rest", () => {
    const typedOver = { ...base, classId: "warlock" as const, specId: "affliction", level: 10, faction: FACTION.horde, includePvp: true };
    expect(characterReset(typedOver, base)).toEqual({ ...base, includePvp: true });
  });
});

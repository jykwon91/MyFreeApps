import { DEFAULT_GEAR_SETTINGS } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { changedGearSettings } from "../src/utils/changedGearSettings";

describe("which gear settings were changed from where they started", () => {
  const base = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock" as const, specId: "demonology", level: 30, faction: FACTION.alliance, includePvp: false };

  it("is nothing when none differ", () => {
    expect(changedGearSettings(base, { ...base })).toEqual({});
  });

  it("names each field that differs, and only those", () => {
    expect(changedGearSettings(base, { ...base, classId: "mage", specId: "fire", level: null, faction: FACTION.horde, includePvp: true })).toEqual({
      classId: "mage",
      specId: "fire",
      level: null,
      faction: FACTION.horde,
      includePvp: true,
    });
    expect(changedGearSettings(base, { ...base, level: 31 })).toEqual({ level: 31 });
  });
});

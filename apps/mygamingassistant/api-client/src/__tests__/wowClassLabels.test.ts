import { describe, expect, it } from "vitest";
import { findClass } from "../wow/data/classes";
import { CLASS_PROFICIENCIES } from "../wow/data/gear/classProficiencies";
import {
  armorLabel,
  classRolesLabel,
  dualWieldLabel,
  resourceLabel,
  weaponsLabel,
} from "../wow/lib/classes/classRoleLabel";

const NOTHING = { armor: [], heavyArmor: null, oneHand: [], twoHand: [], ranged: [], shield: false, dualWieldLevel: null };

describe("a class's labels", () => {
  it.each([
    ["druid", "Healer · Tank · DPS"],
    ["warrior", "Tank · DPS"],
    ["priest", "Healer · DPS"],
    ["mage", "DPS"],
  ])("names each of %s's roles once", (id, label) => {
    expect(classRolesLabel(findClass(id)!)).toBe(label);
  });

  it("names the resource", () => {
    expect(resourceLabel("rage")).toBe("Rage");
  });

  it("says when heavy armor is trained", () => {
    expect(armorLabel({ ...NOTHING, armor: ["Cloth", "Leather"] })).toBe("Cloth, Leather");
    expect(armorLabel({ ...NOTHING, armor: ["Leather"], heavyArmor: { type: "Mail", level: 40 } })).toBe(
      "Leather, Mail (trains at level 40)",
    );
  });

  it("lists each weapon type once, or None", () => {
    expect(weaponsLabel({ ...NOTHING, oneHand: ["Axe", "Mace"], twoHand: ["Axe", "Staff"], ranged: ["Bow"] })).toBe(
      "Axe, Mace, Staff, Bow",
    );
    expect(weaponsLabel(NOTHING)).toBe("None");
  });

  it("says when dual wield is trained, and nothing for a class that never can", () => {
    expect(dualWieldLabel(NOTHING)).toBeNull();
    expect(dualWieldLabel({ ...NOTHING, dualWieldLevel: 1 })).toBe("Dual wield");
    expect(dualWieldLabel(CLASS_PROFICIENCIES.warrior)).toMatch(/^Dual wield \(trains at level \d+\)$/);
  });
});

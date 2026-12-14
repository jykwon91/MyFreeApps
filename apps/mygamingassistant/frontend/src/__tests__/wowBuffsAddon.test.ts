import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import addonLua from "../../addon/MGABuffs/MGABuffs.lua?raw";
import hubLua from "../../addon/MGAHub/MGAHub.lua?raw";
import addonToc from "../../addon/MGABuffs/MGABuffs.toc?raw";
import { buffsAddonZip } from "@/games/wow-forever/lib/buffsAddon/buffsAddonZip";
import { HUB_ZIP_PATHS } from "@/test/addonLua/hubZipPaths";
import { runAddonLua } from "@/test/addonLua/runAddonLua";
import { WOW_BUFF_STUBS } from "@/test/addonLua/wowBuffStubs.lua";

const MAJOR_SOULSTONE = 16896;
const SOULSTONE_BUFF = 20765;
const ARMORED = 'units.player.buffs = { buff("Demon Armor", now + 1200) }';
const FED = 'table.insert(units.player.buffs, buff("Well Fed", now + 600))';
const STONE_IN_BAGS = `bags[0] = { ${MAJOR_SOULSTONE} }`;

const plain = (lines: string[]): string[] => lines.map((l) => l.replace(/\|c[0-9a-f]{8}|\|r/g, ""));

/** Runs `setup`, loads the addon, logs in, then runs `then`; returns what was drawn, flashed and said after login (or after `then` when it clears), colour codes stripped. */
function run(setup: string, then = ""): string[] {
  return plain(runAddonLua(
    [
      ["setup", setup],
      ["MGAHub.lua", hubLua],
      ["MGABuffs.lua", addonLua],
      ["then", `clear(); fire("PLAYER_LOGIN"); ${then}`],
    ],
    WOW_BUFF_STUBS,
  ));
}

const rows = (lines: string[]): string[] => lines.filter((l) => l.startsWith("row: ")).map((l) => l.slice(5));

describe("MGA Buffs files", () => {
  it("loads the addon from its toc, on the Forever interface, after MGA Hub", () => {
    expect(addonToc).toContain("## Interface: 16001");
    expect(addonToc).toContain("## Dependencies: MGAHub");
    expect(addonToc).toContain("## SavedVariables: MGABuffsSettings");
    expect(addonToc.trim().split(/\r?\n/).slice(-1)).toEqual(["MGABuffs.lua"]);
    expect(addonToc).not.toContain("MGAHub.lua");
  });

  it("zips the addon inside its folder, MGA Hub beside it", () => {
    const files = unzipSync(buffsAddonZip());
    expect(Object.keys(files).sort()).toEqual(["MGABuffs/", "MGABuffs/MGABuffs.lua", "MGABuffs/MGABuffs.toc", ...HUB_ZIP_PATHS].sort());
    expect(strFromU8(files["MGABuffs/MGABuffs.lua"])).toBe(addonLua);
  });
});

describe("MGA Buffs broken gear", () => {
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;

  it("names every worn item at 0 durability, and ignores worn ones that aren't", () => {
    expect(rows(run(`${quiet}; durability[5] = { 0, 100 }; durability[16] = { 0, 75 }; durability[7] = { 1, 90 }`))).toEqual([
      "Broken, repair: chest, main hand",
    ]);
    expect(rows(run(`${quiet}; durability[5] = { 40, 100 }`))).toEqual([]);
  });

  it("flashes when an item breaks, and clears once repaired", () => {
    expect(run(quiet, 'clear(); durability[5] = { 0, 100 }; fire("UPDATE_INVENTORY_DURABILITY")')).toEqual([
      "row: Broken, repair: chest", "flash: Broken, repair: chest", "sound",
    ]);
    expect(run(`${quiet}; durability[5] = { 0, 100 }`, 'clear(); durability[5] = { 100, 100 }; fire("UPDATE_INVENTORY_DURABILITY")')).toEqual(["hidden"]);
  });

  it("doesn't flash again when one of two broken items is repaired", () => {
    const lines = run(`${quiet}; durability[5] = { 0, 100 }; durability[7] = { 0, 90 }`, 'clear(); durability[5] = { 100, 100 }; fire("UPDATE_INVENTORY_DURABILITY")');
    expect(lines).toEqual(["row: Broken, repair: legs"]);
  });

  it("keeps room in the list for every reminder a Warlock can get at once", () => {
    const group = ["PRIEST", "MAGE", "DRUID", "PALADIN"].map((c, i) => `units.party${i + 1} = unit("${c}", 60, "P${i}")`).join("; ");
    const lines = rows(run(`durability[5] = { 0, 100 }; units.pet = nil; bags[4] = nil; weaponEnchant.has = false; group = "party"; ${group}`));
    expect(lines).toHaveLength(11);
  });

  it("turns off from the slash command", () => {
    expect(rows(run(`${quiet}; durability[5] = { 0, 100 }`, 'SlashCmdList.MGABUFFS("durability"); clear(); tick()'))).toEqual([]);
  });
});

describe("MGA Buffs pet", () => {
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;
  const alone = `${quiet}; units.pet = nil`;
  const hunter = 'units.player = unit("HUNTER", 20, "Me", { buffs = { buff("Well Fed", now + 600) } }); units.pet = nil';

  it("reminds a Warlock with no demon out, and a Hunter with no pet", () => {
    expect(rows(run(alone))).toEqual(["No demon out: summon one"]);
    expect(rows(run(hunter))).toEqual(["No pet out: Call Pet or Revive Pet"]);
    expect(rows(run(quiet))).toEqual([]);
  });

  it("says when the pet is dead", () => {
    expect(rows(run(`${quiet}; units.pet.dead = true`))).toEqual(["Your pet is dead"]);
  });

  it("stays quiet until you can summon or call a pet, and for other classes", () => {
    const unlearn = [688, 697, 712, 713, 691].map((id) => `knownSpells[${id}] = false`).join("; ");
    expect(rows(run(`${alone}; ${unlearn}`))).toEqual([]);
    expect(rows(run(`${hunter}; knownSpells[883] = false`))).toEqual([]);
    expect(rows(run('units.player = unit("ROGUE", 30, "Me", { buffs = { buff("Well Fed", now + 600) } }); units.pet = nil'))).toEqual([]);
  });

  it("leaves a Warlock who sacrificed their demon alone, and one whose buffs are hidden", () => {
    for (const name of ["Burning Shadow", "Fel Stamina", "Touch of Fire", "Fel Energy"]) {
      expect(rows(run(`${alone}; table.insert(units.player.buffs, buff("${name}", now + 7000))`))).toEqual([]);
    }
    expect(rows(run(`${alone}; units.player.secret = true`))).toEqual([]);
  });

  it("stays quiet mounted or flying, and gives the pet a moment to come back", () => {
    expect(rows(run(`${alone}; mounted = true`))).toEqual([]);
    expect(rows(run(`${alone}; onTaxi = true`))).toEqual([]);
    expect(rows(run(`${alone}; mounted = true`, "clear(); mounted = false; now = now + 1; tick()"))).toEqual([]);
    expect(rows(run(`${alone}; mounted = true`, "clear(); mounted = false; now = now + 4; tick()"))).toEqual(["No demon out: summon one"]);
  });

  it("flashes when the pet goes, and clears when one is summoned", () => {
    expect(run(quiet, 'clear(); units.pet = nil; fire("UNIT_PET", "player")')).toEqual(["row: No demon out: summon one", "flash: No demon out: summon one", "sound"]);
    expect(run(alone, 'clear(); units.pet = unit("WARRIOR", 15, "Imp"); fire("UNIT_PET", "player")')).toEqual(["hidden"]);
  });

  it("turns off from the slash command", () => {
    expect(rows(run(alone, `clear(); SlashCmdList.MGABUFFS("pet"); clear(); tick()`))).toEqual([]);
  });
});

describe("MGA Buffs armor", () => {
  it("lists what a Warlock is missing at login without a flash, then flashes a new reminder once with a sound", () => {
    const lines = run("");
    expect(rows(lines)).toEqual(["No Demon Armor", "No Soulstone in your bags: Create Soulstone", "Not Well Fed: eat buff food"]);
    expect(lines.filter((l) => l.startsWith("flash: ") || l === "sound")).toEqual([]);
    const later = run(`${ARMORED}; ${FED}; ${STONE_IN_BAGS}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }`, "clear(); units.player.buffs = {}; tick(); tick()");
    expect(later).toEqual(["row: No Demon Armor", "row: Not Well Fed: eat buff food", "flash: No Demon Armor", "sound", "flash: Not Well Fed: eat buff food", "sound"]);
  });

  it("stays silent with the sound off", () => {
    expect(run(FED, `clear(); SlashCmdList.MGABUFFS("sound"); clear(); units.player.buffs = {}; tick()`).filter((l) => l.startsWith("flash: ") || l === "sound")).toEqual([]);
  });

  it("says Demon Skin before level 20, and skips the Soulstone before 18", () => {
    expect(rows(run(`units.player.level = 15; ${FED}`))).toEqual(["No Demon Skin"]);
  });

  it("warns when the armor has 3 minutes or less left, not before", () => {
    expect(rows(run(`units.player.buffs = { buff("Demon Armor", now + 150) }; ${FED}; ${STONE_IN_BAGS}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }`))).toEqual([
      "Demon Armor: 3 min left",
    ]);
    expect(rows(run(`units.player.buffs = { buff("Demon Armor", now + 181) }; ${FED}; ${STONE_IN_BAGS}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }`))).toEqual([]);
    expect(rows(run(`units.player.buffs = { buff("Demon Armor", now + 30) }; ${FED}; units.player.level = 15`))).toEqual([
      "Demon Armor: under a minute left",
    ]);
  });

  it("knows a Mage's armor spells and a Priest's Inner Fire", () => {
    expect(rows(run(`units.player = unit("MAGE", 60, "Me"); ${FED}; table.insert(units.player.buffs, buff("Arcane Brilliance"))`))).toEqual([
      "No Frost, Ice or Mage Armor",
    ]);
    expect(rows(run(`units.player = unit("MAGE", 60, "Me"); ${FED}; table.insert(units.player.buffs, buff("Ice Armor", now + 900)); table.insert(units.player.buffs, buff("Arcane Intellect", now + 900))`))).toEqual([]);
    expect(rows(run(`units.player = unit("PRIEST", 11, "Me"); ${FED}; table.insert(units.player.buffs, buff("Power Word: Fortitude"))`))).toEqual([]);
  });
});

describe("MGA Buffs Soulstone", () => {
  const ready = `${ARMORED}; ${FED}; ${STONE_IN_BAGS}`;

  it("says a ready stone in your bags should go on you when solo, on someone in a group", () => {
    expect(rows(run(ready))).toEqual(["Soulstone ready: put it on yourself"]);
    expect(rows(run(`${ready}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob")`))).toEqual([
      "Soulstone ready: put it on someone",
    ]);
  });

  it("doesn't ask for a stone before you've trained Create Soulstone", () => {
    expect(rows(run(`${ARMORED}; ${FED}; for _, id in ipairs({ 693, 20752, 20755, 20756, 20757 }) do knownSpells[id] = false end`))).toEqual([]);
  });

  it("stays quiet while the stone is on cooldown", () => {
    expect(rows(run(`${ready}; cooldowns[${MAJOR_SOULSTONE}] = { start = now - 60, duration = 1800 }`))).toEqual([]);
  });

  it("warns when your Soulstone on a groupmate is about to run out", () => {
    const party = `${ready}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob")`;
    const onBob = (expires: string, source = "player") =>
      `${party}; units.party1.buffs = { buff("Soulstone Resurrection", ${expires}, { spellId = ${SOULSTONE_BUFF}, source = "${source}" }) }`;
    expect(rows(run(onBob("now + 120")))).toEqual(["Soulstone on Bob: 2 min left"]);
    expect(rows(run(onBob("now + 900")))).toEqual([]);
    // Another Warlock's stone on Bob isn't yours.
    expect(rows(run(`${onBob("now + 900", "party2")}; units.party2 = unit("WARLOCK", 60, "Kim")`))).toEqual([
      "Soulstone ready: put it on someone",
    ]);
  });

  it("times the stone from your cast when the client gives no timer for a groupmate's buff", () => {
    const later = 'units.player.buffs = { buff("Demon Armor", now + 5000), buff("Well Fed", now + 5000) }';
    const setup = `${ready}; ${later}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob")
      units.party1.buffs = { buff("Soulstone Resurrection", 0, { spellId = ${SOULSTONE_BUFF} }) }`;
    const then = `fire("UNIT_SPELLCAST_SUCCEEDED", "player", "cast", ${SOULSTONE_BUFF}); now = now + 1700; clear(); tick()`;
    expect(rows(run(setup, then))).toEqual(["Soulstone on Bob: 2 min left"]);
  });
});

describe("MGA Buffs food", () => {
  const base = `${ARMORED}; units.player.level = 15`;

  it("stays quiet while you eat, and counts the foods whose buff has another name", () => {
    expect(rows(run(`${base}; table.insert(units.player.buffs, buff("Food", now + 20))`))).toEqual([]);
    expect(rows(run(`${base}; table.insert(units.player.buffs, buff("Increased Stamina", now + 900))`))).toEqual([]);
    expect(rows(run(`${base}; table.insert(units.player.buffs, buff("Well Fed", now + 100))`))).toEqual(["Well Fed: 2 min left"]);
  });
});

describe("MGA Buffs group buffs", () => {
  const me = `${ARMORED}; ${FED}; units.player.level = 15; group = "party"`;

  it("names who to ask, only for classes in the group, and Arcane Intellect only for mana users", () => {
    const party = `${me}; units.party1 = unit("PRIEST", 60, "Bob"); units.party2 = unit("MAGE", 60, "Ann")`;
    expect(rows(run(party))).toEqual(["No Fortitude: ask Bob (Priest)", "No Arcane Intellect: ask Ann (Mage)"]);
    expect(rows(run(`${party}; units.player = unit("WARRIOR", 60, "Me", { buffs = { buff("Well Fed", now + 600) } })`))).toEqual(["No Fortitude: ask Bob (Priest)"]);
    expect(rows(run(`${party}; table.insert(units.player.buffs, buff("Prayer of Fortitude", now + 100)); table.insert(units.player.buffs, buff("Arcane Intellect", now + 900))`))).toEqual([
      "Fortitude: 2 min left, ask Bob (Priest)",
    ]);
  });

  it("keeps Arcane Intellect for a Druid in Bear or Cat form, and says to cast what you can cast", () => {
    const setup = `units.player = unit("DRUID", 60, "Me", { buffs = { buff("Well Fed", now + 600), buff("Mark of the Wild", now + 900) } }); group = "party"; units.party1 = unit("MAGE", 60, "Ann")`;
    expect(rows(run(setup))).toEqual(["No Arcane Intellect: ask Ann (Mage)", "Mark of the Wild missing on Ann"]);
    expect(rows(run(`${me}; units.player = unit("PRIEST", 60, "Me", { buffs = { buff("Inner Fire", now + 500), buff("Well Fed", now + 600) } })`))).toEqual(["No Fortitude: cast it"]);
  });

  it("asks someone whose name hasn't loaded yet", () => {
    expect(rows(run(`${me}; units.party1 = unit("PRIEST", 60, nil)`))).toEqual([
      "No Fortitude: ask someone (Priest)",
    ]);
  });

  it("skips a caster who is dead or offline", () => {
    expect(rows(run(`${me}; units.party1 = unit("DRUID", 60, "Bob", { dead = true }); units.party2 = unit("PRIEST", 60, "Ann", { connected = false })`))).toEqual([]);
  });

  it("reads raid members", () => {
    const setup = `${me}; group = "raid"; raid = { units.player, unit("DRUID", 60, "Lee") }; units.raid1 = raid[1]; units.raid2 = raid[2]`;
    expect(rows(run(setup))).toEqual(["No Mark of the Wild: ask Lee (Druid)"]);
  });
});

describe("MGA Buffs Healthstone", () => {
  const NO_STONE = "bags[4] = nil";
  const warlock = `${ARMORED}; ${FED}; units.player.level = 15; ${NO_STONE}`;
  const rogue = `units.player = unit("ROGUE", 30, "Me", { buffs = { buff("Well Fed", now + 600) } }); ${NO_STONE}`;

  it("tells a Warlock with no Healthstone to make one, once Create Healthstone is trained", () => {
    expect(rows(run(warlock))).toEqual(["No Healthstone in your bags: Create Healthstone"]);
    const untrained = [6201, 6202, 5699, 11729, 11730, 11731, 20018, 23517, 23518, 23519, 23520, 23521, 23522, 23813, 23814, 23815, 23816, 23817, 23818, 23819, 23820, 23821, 28023]
      .map((id) => `knownSpells[${id}] = false`).join("; ");
    expect(rows(run(`${warlock}; ${untrained}`))).toEqual([]);
  });

  it("counts every rank, the Improved Healthstone ones too", () => {
    expect(rows(run(`${warlock}; bags[1] = { 19013 }`))).toEqual([]);
    expect(rows(run(`${warlock}; bags[2] = { 5512 }`))).toEqual([]);
  });

  it("asks the Warlock in your group, and stays quiet solo or with a Warlock under 10", () => {
    expect(rows(run(rogue))).toEqual([]);
    expect(rows(run(`${rogue}; group = "party"; units.party1 = unit("WARLOCK", 40, "Kim")`))).toEqual(["No Healthstone: ask Kim (Warlock)"]);
    expect(rows(run(`${rogue}; group = "party"; units.party1 = unit("WARLOCK", 9, "Kim")`))).toEqual([]);
    expect(rows(run(`${rogue}; group = "party"; units.party1 = unit("WARLOCK", 40, "Kim", { dead = true })`))).toEqual([]);
  });

  it("turns off from the slash command", () => {
    expect(rows(run(warlock, `clear(); SlashCmdList.MGABUFFS("healthstone"); clear(); tick()`))).toEqual([]);
  });
});

describe("MGA Buffs weapon stone", () => {
  const base = `${ARMORED}; ${FED}; ${STONE_IN_BAGS}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }; bags[4] = { 5509 }`;
  const bare = `${base}; weaponEnchant = { has = false, ms = 0 }`;

  it("says to use the stone in your bags when the weapon has no enchant", () => {
    expect(rows(run(`${bare}; bags[1] = { 9999 }; itemNames[9999] = "Lesser Firestone"`))).toEqual(["Use your Lesser Firestone on your weapon"]);
    expect(rows(run(`${bare}; bags[1] = { 9998 }; itemNames[9998] = "Major Spellstone"`))).toEqual(["Use your Major Spellstone on your weapon"]);
  });

  it("flashes the reminder once it shows up after login", () => {
    const lines = run(`${base}; bags[1] = { 9999 }; itemNames[9999] = "Firestone"`, `clear(); weaponEnchant = { has = false, ms = 0 }; fire("UNIT_INVENTORY_CHANGED", "player")`);
    expect(lines).toEqual(["row: Use your Firestone on your weapon", "flash: Use your Firestone on your weapon", "sound"]);
  });

  it("says to make one when there is none in your bags", () => {
    expect(rows(run(bare))).toEqual(["No weapon stone: make a Firestone or Spellstone"]);
    expect(rows(run(`${bare}; for _, id in ipairs({ 2362, 17727, 17728 }) do knownSpells[id] = false end`))).toEqual(["No weapon stone: make a Firestone"]);
    expect(rows(run(`${bare}; for _, id in ipairs({ 6366, 17951, 17952, 17953 }) do knownSpells[id] = false end`))).toEqual(["No weapon stone: make a Spellstone"]);
  });

  it("stays quiet while any main-hand enchant lasts", () => {
    expect(rows(run(base))).toEqual([]);
    expect(rows(run(`${base}; weaponEnchant = { has = true, ms = 181000 }`))).toEqual([]);
  });

  it("warns when the enchant has the minutes threshold or less left", () => {
    expect(rows(run(`${base}; weaponEnchant = { has = true, ms = 150000 }`))).toEqual(["Weapon enchant: 3 min left"]);
    expect(rows(run(`${base}; weaponEnchant = { has = true, ms = 30000 }`))).toEqual(["Weapon enchant: under a minute left"]);
  });

  it("is for Warlocks only", () => {
    expect(rows(run(`units.player = unit("MAGE", 60, "Me"); ${FED}; table.insert(units.player.buffs, buff("Ice Armor", now + 900)); table.insert(units.player.buffs, buff("Arcane Intellect", now + 900)); weaponEnchant = { has = false, ms = 0 }`))).toEqual([]);
  });

  it("stays quiet until a Warlock knows Create Firestone or Create Spellstone", () => {
    const unlearn = [6366, 17951, 17952, 17953, 2362, 17727, 17728].map((id) => `knownSpells[${id}] = false`).join("; ");
    expect(rows(run(`${bare}; ${unlearn}`))).toEqual([]);
  });

  it("turns off from the slash command", () => {
    expect(rows(run(bare, `clear(); SlashCmdList.MGABUFFS("stone"); clear(); tick()`))).toEqual([]);
  });
});

describe("MGA Buffs Paladin Blessings", () => {
  const rogue = `units.player = unit("ROGUE", 30, "Me", { buffs = { buff("Well Fed", now + 600) } }); group = "party"; units.party1 = unit("PALADIN", 40, "Pat")`;

  it("asks the Paladin in your group for a Blessing, any one of them", () => {
    expect(rows(run(rogue))).toEqual(["No Blessing: ask Pat (Paladin)"]);
    expect(rows(run(`${rogue}; table.insert(units.player.buffs, buff("Blessing of Kings", now + 60))`))).toEqual([]);
    expect(rows(run(`${rogue}; table.insert(units.player.buffs, buff("Greater Blessing of Might", now + 800))`))).toEqual([]);
  });

  it("doesn't call a 5-minute Blessing \"running out\"", () => {
    expect(rows(run(`${rogue}; table.insert(units.player.buffs, buff("Blessing of Might", now + 120))`))).toEqual([]);
  });
});

describe("MGA Buffs party: buffs you can cast", () => {
  const priest = `units.player = unit("PRIEST", 60, "Me", { buffs = { buff("Inner Fire", now + 900), buff("Well Fed", now + 600), buff("Power Word: Fortitude", now + 900), buff("Divine Spirit", now + 900), buff("Arcane Intellect", now + 900) } }); group = "party"`;
  const DIVINE_SPIRIT_OFF = [14752, 14818, 14819, 16875, 27841, 27681].map((id) => `knownSpells[${id}] = false`).join("; ");

  it("names who in your party is missing your buffs, and skips Divine Spirit on a Warrior", () => {
    const party = `${priest}; units.party1 = unit("WARRIOR", 60, "Bob"); units.party2 = unit("MAGE", 60, "Ann")`;
    expect(rows(run(party))).toEqual(["Fortitude missing on Bob, Ann", "Divine Spirit missing on Ann"]);
  });

  it("counts a group version and a groupmate's own buff as covered", () => {
    const party = `${priest}; ${DIVINE_SPIRIT_OFF}; units.party1 = unit("WARRIOR", 60, "Bob", { buffs = { buff("Prayer of Fortitude", now + 900) } })`;
    expect(rows(run(party))).toEqual([]);
  });

  it("leaves Divine Spirit out when you don't have the talent, and never asks others for it", () => {
    expect(rows(run(`${priest}; ${DIVINE_SPIRIT_OFF}; units.party1 = unit("MAGE", 60, "Ann", { buffs = { buff("Power Word: Fortitude", now + 900) } })`))).toEqual([]);
    const mage = `units.player = unit("MAGE", 60, "Me", { buffs = { buff("Ice Armor", now + 900), buff("Arcane Intellect", now + 900), buff("Well Fed", now + 600), buff("Power Word: Fortitude", now + 900) } }); group = "party"; units.party1 = unit("PRIEST", 60, "Pri", { buffs = { buff("Arcane Intellect", now + 900) } })`;
    expect(rows(run(mage))).toEqual([]);
  });

  it("counts groupmates out of range instead of naming them, and skips dead or offline ones", () => {
    const party = `${priest}; ${DIVINE_SPIRIT_OFF}; units.party1 = unit("WARRIOR", 60, "Bob"); units.party2 = unit("ROGUE", 60, "Ann"); inRange.party2 = false; units.party3 = unit("HUNTER", 60, "Dee", { dead = true }); units.party4 = unit("WARLOCK", 60, "Kim", { connected = false })`;
    expect(rows(run(party))).toEqual(["Fortitude missing on Bob (+1 out of range)"]);
    expect(rows(run(`${party}; inRange.party1 = false`))).toEqual(["Fortitude missing on 2 out of range"]);
  });

  it("shortens a long raid list", () => {
    const names = ["Ann", "Bob", "Cat", "Dee", "Eve"];
    const raid = names.map((n, i) => `units.raid${i + 2} = unit("WARRIOR", 60, "${n}")`).join("; ");
    expect(rows(run(`${priest}; ${DIVINE_SPIRIT_OFF}; group = "raid"; units.raid1 = units.player; ${raid}`))).toEqual(["Fortitude missing on Ann, Bob, Cat and 2 more"]);
  });

  it("stays quiet solo, and turns off from the slash command", () => {
    expect(rows(run(priest))).toEqual([]);
    const party = `${priest}; units.party1 = unit("WARRIOR", 60, "Bob")`;
    expect(rows(run(party, `clear(); SlashCmdList.MGABUFFS("party"); clear(); tick()`))).toEqual([]);
  });
});

describe("MGA Buffs list", () => {
  it("hides in combat and doesn't flash again after it", () => {
    const lines = run("", 'clear(); combat = true; fire("PLAYER_REGEN_DISABLED"); tick(); combat = false; tick()');
    expect(lines[0]).toBe("hidden");
    expect(lines.filter((l) => l.startsWith("flash: ") || l === "sound")).toEqual([]);
    expect(rows(lines)).toHaveLength(3);
  });

  it("redraws nothing while nothing changed", () => {
    expect(run("", "clear(); tick(); tick()")).toEqual([]);
  });

  it("hides while you're dead", () => {
    expect(run("", "clear(); units.player.dead = true; tick()")).toEqual(["hidden"]);
  });

  it("works on clients with only UnitBuff", () => {
    expect(rows(run(`C_UnitAuras = nil; ${ARMORED}; ${FED}; units.player.level = 15`))).toEqual([]);
    expect(rows(run(`C_UnitAuras = nil; ${FED}; units.player.level = 15`))).toEqual(["No Demon Skin"]);
  });

  it("uses settings saved last session, which the game loads after the addon", () => {
    expect(runAddonLua(
      [
        ["MGAHub.lua", hubLua],
        ["MGABuffs.lua", addonLua],
        ["then", `MGABuffsSettings = { food = false, soulstone = false }; clear(); fire("PLAYER_LOGIN")`],
      ],
      WOW_BUFF_STUBS,
    ).filter((l) => l.startsWith("row: "))).toEqual(["row: No Demon Armor"]);
  });

  it("still draws the list when the mid-screen flash breaks, and says so once", () => {
    const lines = run(FED, 'clear(); RaidNotice_AddMessage = function() error("no frame") end; units.player.buffs = {}; tick(); tick()');
    expect(rows(lines)).toEqual(["No Demon Armor", "No Soulstone in your bags: Create Soulstone", "Not Well Fed: eat buff food"]);
    expect(lines.filter((l) => l.startsWith("chat: MGA Buffs: can't flash reminders mid-screen:"))).toHaveLength(1);
    expect(lines).not.toContain("hidden");
  });

  it("pauses buff reminders and says so once when the game hides your buffs, then picks up again", () => {
    const lines = run(FED, "clear(); units.player.secret = true; tick(); tick()");
    expect(lines.filter((l) => l.startsWith("chat: MGA Buffs: stopped checking:"))).toHaveLength(0);
    expect(lines.filter((l) => l.includes("hiding buffs"))).toHaveLength(1);
    // Even the Soulstone check waits: a hidden buff list might be holding your stone.
    expect(rows(lines)).toEqual([]);
    const back = run(FED, "units.player.secret = true; tick(); clear(); units.player.secret = false; tick()");
    expect(rows(back)).toEqual(["No Demon Armor", "No Soulstone in your bags: Create Soulstone"]);
  });

  it("skips a groupmate whose buffs the game hides instead of saying they're missing", () => {
    const setup = `${ARMORED}; ${FED}; units.player.level = 15; group = "party"; units.player.class = "PRIEST"; units.player.buffs = { buff("Inner Fire", now + 900), buff("Power Word: Fortitude", now + 900), buff("Well Fed", now + 600) }; units.party1 = unit("WARRIOR", 60, "Bob", { secret = true }); units.party2 = unit("ROGUE", 60, "Ann")`;
    const lines = run(setup);
    expect(lines.filter((l) => l.startsWith("chat: MGA Buffs: stopped checking:"))).toHaveLength(0);
    expect(rows(lines).filter((r) => r.includes("Fortitude"))).toEqual(["Fortitude missing on Ann"]);
  });

  it("treats a buff the client returns as a secret value like a hidden list", () => {
    const lines = run(`${FED}; table.insert(units.player.buffs, buff(SECRET))`);
    expect(lines.filter((l) => l.includes("hiding buffs"))).toHaveLength(1);
    expect(rows(lines)).toEqual([]);
  });

  it("holds the Soulstone reminder while a groupmate's buffs are hidden", () => {
    const setup = `${ARMORED}; ${FED}; ${STONE_IN_BAGS}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob", { secret = true })`;
    const lines = run(setup);
    expect(rows(lines).filter((r) => r.includes("Soulstone"))).toEqual([]);
    expect(lines.filter((l) => l.includes("hiding buffs"))).toHaveLength(0);
    expect(rows(run(setup.replace("secret = true", "secret = false")))).toContain("Soulstone ready: put it on someone");
  });

  it("says the note again the next time your buffs are hidden", () => {
    const lines = run(FED, "units.player.secret = true; tick(); units.player.secret = false; tick(); units.player.secret = true; tick()");
    expect(lines.filter((l) => l.includes("hiding buffs"))).toHaveLength(2);
  });

  it("says once, not every second, when a client API surprises it", () => {
    const lines = run("", 'clear(); UnitLevel = function() error("no level") end; tick(); tick()');
    expect(lines.filter((l) => l.startsWith("chat: MGA Buffs: stopped checking:"))).toHaveLength(1);
  });
});

describe("MGA Buffs options window", () => {
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;
  const box = (key: string): string => `MGABuffsOptions_${key}`;

  it("adds its section to the MGA settings (Options > AddOns > MGA) and shows the saved settings", () => {
    const lines = runAddonLua(
      [
        ["MGAHub.lua", hubLua],
        ["MGABuffs.lua", addonLua],
        ["then", `MGABuffsSettings = { food = false, minutes = 5, locked = false }; fire("PLAYER_LOGIN")
          for _, k in ipairs({ "armor", "soulstone", "healthstone", "food", "group", "party", "sound", "unlock" }) do
            DEFAULT_CHAT_FRAME:AddMessage(k .. "=" .. tostring(_G["MGABuffsOptions_" .. k]:GetChecked()))
          end
          DEFAULT_CHAT_FRAME:AddMessage(MGABuffsOptions_minutesText.text)`],
      ],
      WOW_BUFF_STUBS,
    );
    expect(lines).toContain("options: added MGA");
    expect(lines.filter((l) => l.startsWith("chat: "))).toEqual([
      "chat: armor=true",
      "chat: soulstone=true",
      "chat: healthstone=true",
      "chat: food=false",
      "chat: group=true",
      "chat: party=true",
      "chat: sound=true",
      "chat: unlock=true",
      "chat: 5 minutes",
    ]);
  });

  it("turns a reminder off and on with its checkbox", () => {
    expect(run(`units.player.buffs = { buff("Demon Armor", now + 1200) }; units.player.level = 15`, `clear(); click(${box("food")})`)).toEqual(["hidden"]);
    const back = run(`units.player.buffs = { buff("Demon Armor", now + 1200) }; units.player.level = 15`, `click(${box("food")}); clear(); click(${box("food")})`);
    expect(rows(back)).toEqual(["Not Well Fed: eat buff food"]);
  });

  it("warns earlier or later with the - and + buttons, between 1 and 30 minutes", () => {
    const base = `units.player.buffs = { buff("Demon Armor", now + 240) }; ${FED}; units.player.level = 15`;
    const lines = run(base, `clear(); click(MGABuffsOptions_plus); click(MGABuffsOptions_plus); DEFAULT_CHAT_FRAME:AddMessage(MGABuffsOptions_minutesText.text)`);
    expect(lines.filter((l) => l.startsWith("flash: ") || l === "sound")).toEqual(["flash: Demon Armor: 4 min left", "sound"]);
    expect(rows(lines)).toContain("Demon Armor: 4 min left");
    expect(lines.slice(-1)[0]).toBe("chat: 5 minutes");
    const floor = run(quiet, `for _ = 1, 5 do click(MGABuffsOptions_minus) end; DEFAULT_CHAT_FRAME:AddMessage(MGABuffsOptions_minutesText.text .. " " .. MGABuffsSettings.minutes)`);
    expect(floor.slice(-1)[0]).toBe("chat: 1 minute 1");
    const ceiling = run(quiet, `MGABuffsSettings.minutes = 29; click(MGABuffsOptions_plus); click(MGABuffsOptions_plus); DEFAULT_CHAT_FRAME:AddMessage(MGABuffsSettings.minutes)`);
    expect(ceiling.slice(-1)[0]).toBe("chat: 30");
  });

  it("turns the flash and sound off", () => {
    const lines = run(FED, `click(${box("sound")}); clear(); units.player.buffs = {}; tick()`);
    expect(lines.filter((l) => l.startsWith("flash: ") || l === "sound")).toEqual([]);
    expect(rows(lines)).toContain("No Demon Armor");
  });

  it("unlocks the list to drag it, locks it again, and puts it back with Reset", () => {
    expect(rows(run(quiet, `clear(); click(${box("unlock")})`))).toEqual(["MGA Buffs: drag me, then lock it from the MGA menu"]);
    expect(run(quiet, `click(${box("unlock")}); clear(); click(${box("unlock")})`)).toEqual(["hidden"]);
    const reset = run(quiet, `MGABuffsSettings.point = { "LEFT", "LEFT", 40, 12 }; click(MGABuffsOptions_reset); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.point) .. " " .. table.concat(MGABuffsFrame.point, ","))`);
    expect(reset.slice(-1)[0]).toBe("chat: nil TOP,TOP,0,-140");
  });

  it("shows what's missing in chat with its button", () => {
    const lines = run("units.player.level = 15", `clear(); click(MGABuffsOptions_status)`);
    expect(lines.slice(0, 3)).toEqual([
      "chat: MGA Buffs: durability on, pet on, armor on, soulstone on, healthstone on, stone on, food on, group on, party on; warns 3 min before a buff runs out; sound on.",
      "chat: MGA Buffs: No Demon Skin",
      "chat: MGA Buffs: Not Well Fed: eat buff food",
    ]);
  });

  it("keeps reminding when the settings page can't be built", () => {
    const lines = run(`Settings = { RegisterCanvasLayoutCategory = function() error("no canvas") end, RegisterAddOnCategory = function() end }; ${FED}`);
    expect(lines.some((l) => l.startsWith("chat: MGA: settings page unavailable:"))).toBe(true);
    expect(rows(lines)).toContain("No Demon Armor");
  });

  it("explains in chat when the options page won't open", () => {
    const lines = run(`Settings.OpenToCategory = function() error("no page") end; ${quiet}`, `clear(); SlashCmdList.MGABUFFS("")`);
    expect(lines).toEqual(["chat: MGA: this game version has no AddOns options page, so there are no settings to open."]);
  });

  it("uses the older Interface Options list on clients without the Settings window", () => {
    const lines = run("Settings = nil", `SlashCmdList.MGABUFFS("")`);
    expect(lines).toContain("options: added (old list) MGA");
    expect(lines.slice(-1)[0]).toBe("options: opened (old list) MGA");
  });
});

describe("MGA Buffs in the MGA menu", () => {
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;
  const open = "MGAHub.OpenMenu()";

  it("lists its actions under a Buffs heading, above Settings", () => {
    const lines = run(quiet, `${open}; DEFAULT_CHAT_FRAME:AddMessage(table.concat(menuLines(), " | "))`);
    expect(lines.slice(-1)[0]).toBe("chat: [Buffs] | What's missing now | Move the buff list | Reset the buff list position | - | Settings");
  });

  it("What's missing now says what's missing", () => {
    expect(run("units.player.level = 15", `clear(); ${open}; clickRow("What's missing now")`)[1]).toBe("chat: MGA Buffs: No Demon Skin");
  });

  it("moves and locks the list through the same setting as the Move the list checkbox", () => {
    const unlocked = run(quiet, `clear(); ${open}; clickRow("Move the buff list"); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.locked) .. " " .. tostring(MGABuffsOptions_unlock:GetChecked()))`);
    expect(unlocked.slice(-1)[0]).toBe("chat: false true");
    const relocked = run(quiet, `${open}; clickRow("Move the buff list"); ${open}; DEFAULT_CHAT_FRAME:AddMessage(table.concat(menuLines(), " | ")); clickRow("Lock the buff list"); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.locked))`);
    expect(relocked.find((l) => l.startsWith("chat: [Buffs]"))).toBe("chat: [Buffs] | What's missing now | Lock the buff list | Reset the buff list position | - | Settings");
    expect(relocked.slice(-1)[0]).toBe("chat: true");
  });

  it("puts the list back where it started", () => {
    const lines = run(quiet, `MGABuffsSettings.point = { "LEFT", "LEFT", 40, 12 }; ${open}; clickRow("Reset the buff list position"); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.point))`);
    expect(lines.slice(-1)[0]).toBe("chat: nil");
  });
});

describe("MGA Buffs slash command", () => {
  const slash = (msg: string): string => `SlashCmdList.MGABUFFS(${JSON.stringify(msg)})`;
  const base = `units.player.buffs = { buff("Demon Armor", now + 240) }; ${FED}; units.player.level = 15`;
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;

  it("opens the options window with no arguments", () => {
    expect(run(quiet, `clear(); ${slash("")}`)).toEqual(["options: opened id:MGA"]);
  });

  it("keeps the options window in step with a shortcut", () => {
    const lines = run(quiet, `clear(); ${slash("food")}; ${slash("minutes 7")}; DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsOptions_food:GetChecked()) .. " " .. MGABuffsOptions_minutesText.text)`);
    expect(lines.slice(-1)[0]).toBe("chat: false 7 minutes");
  });

  it("warns earlier with minutes, and rejects a bad number", () => {
    const lines = run(base, `clear(); ${slash("minutes 5")}`);
    expect(lines).toEqual(["row: Demon Armor: 4 min left", "flash: Demon Armor: 4 min left", "sound", "chat: MGA Buffs: warning 5 min before a buff runs out."]);
    expect(run(base, `clear(); ${slash("minutes 99")}`)[0]).toBe("chat: MGA Buffs: give a number of minutes from 1 to 30, like /mgabuffs minutes 5.");
  });

  it("turns a check off and on", () => {
    expect(run(`${ARMORED}; units.player.level = 15`, `clear(); ${slash("food")}`)).toEqual(["hidden", "chat: MGA Buffs: food reminders off."]);
  });

  it("lists what's on and what's missing", () => {
    expect(run(quiet, `clear(); ${slash("status")}`)[1]).toBe("chat: MGA Buffs: nothing missing right now.");
  });

  it("saves where the list was dropped", () => {
    const saved = run("", `MGABuffsFrame.point = { "LEFT", "LEFT", 40, 12 }; MGABuffsFrame.scripts.OnDragStop(MGABuffsFrame); DEFAULT_CHAT_FRAME:AddMessage(table.concat(MGABuffsSettings.point, ","))`);
    expect(saved.slice(-1)[0]).toBe("chat: LEFT,LEFT,40,12");
  });

  it("explains itself for anything else", () => {
    expect(run("", `clear(); ${slash("help")}`)).toEqual([
      "chat: MGA Buffs: /mgabuffs opens the options. Shortcuts: status | durability | pet | armor | soulstone | healthstone | stone | food | group | party | demonalert on|off | stonecombat on|off | demonlead S | stonelead S | mycosis on|off|test | minutes N | sound on|off | unlock | lock | reset",
    ]);
  });
});

const flashes = (lines: string[]): string[] => lines.filter((l) => l.startsWith("flash: ")).map((l) => l.slice(7));
const sounds = (lines: string[]): number => lines.filter((l) => l === "sound").length;
const BANNER = 'DEFAULT_CHAT_FRAME:AddMessage("banner=" .. MGABuffsAlert1.text .. "|" .. MGABuffsAlert2.text)';
const banner = (lines: string[]): string => (lines.filter((l) => l.startsWith("chat: banner=")).slice(-1)[0] ?? "").slice("chat: banner=".length);

describe("MGA Buffs Subjugate Demon countdown", () => {
  const quiet = `${ARMORED}; ${FED}; ${STONE_IN_BAGS}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }`;
  const CAST = 'fire("UNIT_SPELLCAST_SUCCEEDED", "player", "cast", 1098)';
  const IN_COMBAT = 'combat = true; fire("PLAYER_REGEN_DISABLED")';
  const advance = (seconds: number): string => `now = now + ${seconds}; tick()`;
  /** Cast in combat, then step the clock to each (seconds since the cast). */
  const afterCast = (steps: number[], setup = quiet): string[] => {
    let elapsed = 0;
    const then = steps.map((at) => {
      const code = advance(at - elapsed);
      elapsed = at;
      return code;
    });
    return run(setup, `clear(); ${IN_COMBAT}; ${CAST}; ${then.join("; ")}; ${BANNER}`);
  };

  it("says nothing, shows nothing, with no subjugated demon", () => {
    const lines = run(quiet, `clear(); ${IN_COMBAT}; ${advance(100)}; ${advance(200)}; ${BANNER}`);
    expect(flashes(lines)).toEqual([]);
    expect(sounds(lines)).toBe(0);
    expect(banner(lines)).toBe("|");
  });

  it("counts down at 30, 15 and 5 seconds, once each, in combat", () => {
    // 300 s demon: 31 s left is quiet, then each mark speaks once however many ticks follow.
    const lines = afterCast([268, 269, 270, 271, 284, 285, 286, 294, 295, 296, 297]);
    expect(flashes(lines)).toEqual(["Demon breaks free in 30 seconds!", "Demon breaks free in 15 seconds!", "Demon breaks free in 5 seconds!"]);
    expect(sounds(lines)).toBe(3);
  });

  it("shows a big countdown banner only inside the lead time", () => {
    expect(banner(afterCast([200]))).toBe("|");
    expect(banner(afterCast([280]))).toBe("Subjugated demon: 0:20|");
  });

  it("takes the time from the demon's aura when the client lets it be read", () => {
    const aura = `units.pet.buffs = { buff("Subjugate Demon", now + 100, { spellId = 11725 }) }`;
    const lines = afterCast([70], `${quiet}; ${aura}`);
    expect(flashes(lines)).toEqual(["Demon breaks free in 30 seconds!"]);
    expect(banner(lines)).toBe("Subjugated demon: 0:30|");
  });

  it("still counts from the cast when the pet's auras are hidden", () => {
    expect(flashes(afterCast([270], `${quiet}; units.pet.secret = true`))).toEqual(["Demon breaks free in 30 seconds!"]);
  });

  it("picks the timer up from the aura after a /reload", () => {
    const setup = `${quiet}; units.pet.buffs = { buff("Subjugate Demon", now + 20, { spellId = 1098 }) }`;
    expect(flashes(run(setup, `clear(); ${IN_COMBAT}; ${advance(1)}`))).toEqual(["Demon breaks free in 20 seconds!"]);
  });

  it("warns at the lead time you set, with 10 as the shortest", () => {
    expect(flashes(afterCast([240, 270], `${quiet}; MGABuffsSettings = { demonlead = 60 }`))).toEqual([
      "Demon breaks free in 60 seconds!",
      "Demon breaks free in 30 seconds!",
    ]);
    const lines = run(quiet, `clear(); SlashCmdList.MGABUFFS("demonlead 3"); SlashCmdList.MGABUFFS("demonlead 10")`);
    expect(lines.filter((l) => l.startsWith("chat: "))).toEqual([
      "chat: MGA Buffs: give a number of seconds from 10 to 120, like /mgabuffs demonlead 10.",
      "chat: MGA Buffs: warning 10 s before a subjugated demon breaks free.",
    ]);
  });

  it("says the demon broke free when it goes early, after a moment, and the banner lingers then clears", () => {
    const gone = run(quiet, `clear(); ${IN_COMBAT}; ${CAST}; ${advance(60)}; units.pet = nil; fire("UNIT_PET", "player"); ${advance(1)}; ${advance(2)}; ${BANNER}; ${advance(11)}; ${BANNER}`);
    expect(flashes(gone)).toEqual(["Demon broke free!"]);
    expect(sounds(gone)).toBe(1);
    expect(gone.filter((l) => l.startsWith("chat: banner="))).toEqual(["chat: banner=Demon broke free!|", "chat: banner=|"]);
  });

  it("says so when the subjugated demon dies", () => {
    const lines = run(quiet, `clear(); ${IN_COMBAT}; ${CAST}; ${advance(40)}; units.pet.dead = true; ${advance(1)}`);
    expect(flashes(lines)).toEqual(["Your subjugated demon died!"]);
  });

  it("never fires for a demon you summoned", () => {
    const summoned = run(quiet, `clear(); ${IN_COMBAT}; units.pet = nil; ${advance(5)}; units.pet = unit("WARRIOR", 60, "Imp"); ${advance(100)}; units.pet.dead = true; ${advance(1)}; units.pet = nil; ${advance(5)}; ${BANNER}`);
    expect(flashes(summoned)).toEqual([]);
    expect(banner(summoned)).toBe("|");
    // Summoning over a subjugated demon swaps it on purpose.
    const swapped = run(quiet, `clear(); ${IN_COMBAT}; ${CAST}; ${advance(30)}; fire("UNIT_SPELLCAST_SUCCEEDED", "player", "cast", 688); units.pet = nil; ${advance(5)}; units.pet = unit("WARRIOR", 60, "Imp"); ${advance(250)}`);
    expect(flashes(swapped)).toEqual([]);
  });

  it("stays quiet when the cast brought no demon, and through a loading screen", () => {
    expect(flashes(run(quiet, `clear(); ${IN_COMBAT}; units.pet = nil; ${CAST}; ${advance(6)}; ${advance(5)}`))).toEqual([]);
    const loading = run(quiet, `clear(); ${IN_COMBAT}; ${CAST}; ${advance(30)}; fire("PLAYER_ENTERING_WORLD"); units.pet = nil; ${advance(3)}; ${advance(2)}; units.pet = unit("WARRIOR", 60, "Imp"); ${advance(2)}`);
    expect(flashes(loading)).toEqual([]);
  });

  it("stays quiet for other classes, without the spell, with the setting off, with the sound off, and while you are dead", () => {
    const mage = 'units.player = unit("MAGE", 60, "Me")';
    expect(flashes(afterCast([270], `${quiet}; ${mage}`))).toEqual([]);
    expect(flashes(afterCast([270], `${quiet}; for _, id in ipairs({ 1098, 11725, 11726 }) do knownSpells[id] = false end`))).toEqual([]);
    expect(flashes(run(quiet, `clear(); SlashCmdList.MGABUFFS("demonalert off"); ${IN_COMBAT}; ${CAST}; ${advance(270)}; ${BANNER}`))).toEqual([]);
    const mute = run(quiet, `clear(); SlashCmdList.MGABUFFS("sound off"); ${IN_COMBAT}; ${CAST}; ${advance(270)}; ${BANNER}`);
    expect(flashes(mute)).toEqual([]);
    expect(sounds(mute)).toBe(0);
    expect(banner(mute)).toBe("Subjugated demon: 0:30|");
    expect(banner(run(quiet, `clear(); ${IN_COMBAT}; ${CAST}; units.player.dead = true; ${advance(270)}; ${BANNER}`))).toBe("|");
  });

  it("says once when the mid-screen flash breaks, and keeps the banner", () => {
    const lines = run(quiet, `clear(); RaidNotice_AddMessage = function() error("no frame") end; ${IN_COMBAT}; ${CAST}; ${advance(270)}; ${advance(15)}; ${BANNER}`);
    expect(lines.filter((l) => l.startsWith("chat: MGA Buffs: can't flash reminders mid-screen:"))).toHaveLength(1);
    expect(banner(lines)).toBe("Subjugated demon: 0:15|");
  });
});

describe("MGA Buffs Soulstone in combat", () => {
  const party = `${ARMORED}; ${FED}; ${STONE_IN_BAGS}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob"); units.party2 = unit("PRIEST", 60, "Pia")`;
  const IN_COMBAT = 'combat = true; fire("PLAYER_REGEN_DISABLED")';
  const advance = (seconds: number): string => `now = now + ${seconds}; tick()`;
  const mine = (expires: string): string => `buff("Soulstone Resurrection", ${expires}, { spellId = ${SOULSTONE_BUFF} })`;
  const ON_BOB = (expires: string): string => `units.party1.buffs = { ${mine(expires)} }`;

  it("alerts the moment a ready stone could go on someone, once, naming a healer class", () => {
    const lines = run(party, `clear(); ${IN_COMBAT}; ${advance(1)}; ${advance(1)}; ${BANNER}`);
    expect(flashes(lines)).toEqual(["Soulstone ready: Pia (Priest)"]);
    expect(sounds(lines)).toBe(1);
    expect(banner(lines)).toBe("Soulstone ready: Pia (Priest)|");
  });

  it("prefers your friendly player target, and skips a hostile or non-player one", () => {
    expect(flashes(run(party, `clear(); units.target = unit("MAGE", 60, "Tank"); ${IN_COMBAT}`))).toEqual(["Soulstone ready: Tank (your target)"]);
    expect(flashes(run(party, `clear(); units.target = unit("MAGE", 60, "Foe", { hostile = true }); ${IN_COMBAT}`))).toEqual(["Soulstone ready: Pia (Priest)"]);
    expect(flashes(run(party, `clear(); units.target = unit("MAGE", 60, "Guard", { npc = true }); ${IN_COMBAT}`))).toEqual(["Soulstone ready: Pia (Priest)"]);
  });

  it("skips groupmates who are dead or out of range, and says yourself only when alone", () => {
    const far = `${party}; inRange.party2 = false`;
    expect(flashes(run(far, `clear(); ${IN_COMBAT}`))).toEqual(["Soulstone ready: Bob (Warrior)"]);
    expect(flashes(run(`${far}; units.party1.dead = true`, `clear(); ${IN_COMBAT}`))).toEqual([]);
    expect(flashes(run(`${ARMORED}; ${FED}; ${STONE_IN_BAGS}`, `clear(); ${IN_COMBAT}`))).toEqual(["Soulstone ready: yourself"]);
  });

  it("alerts again each time it becomes available: cooldown over, or the stone's target released", () => {
    const then = `clear(); ${ON_BOB("now + 1500")}; ${IN_COMBAT}; ${advance(1)}; ${advance(1)}`;
    // A stone of yours on a living groupmate: nothing to say.
    expect(flashes(run(party, then))).toEqual([]);
    // It runs out or is used up, and the stone is ready again.
    expect(flashes(run(party, `${then}; units.party1.buffs = {}; ${advance(1)}; ${advance(1)}`))).toEqual(["Soulstone ready: Pia (Priest)"]);
    // Used: on cooldown, then ready once the cooldown ends.
    const cooled = `clear(); cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }; ${IN_COMBAT}; ${advance(1)}; cooldowns[${MAJOR_SOULSTONE}] = nil; ${advance(1)}; ${advance(1)}`;
    expect(flashes(run(party, cooled))).toEqual(["Soulstone ready: Pia (Priest)"]);
    // A cooldown ending is noticed from the game's own event, not only the next tick.
    const event = `clear(); cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }; ${IN_COMBAT}; cooldowns[${MAJOR_SOULSTONE}] = nil; now = now + 1; fire("BAG_UPDATE_COOLDOWN")`;
    expect(flashes(run(party, event))).toEqual(["Soulstone ready: Pia (Priest)"]);
    // Ready at the start of the fight, used, ready again: two alerts.
    const reused = `clear(); ${IN_COMBAT}; cooldowns[${MAJOR_SOULSTONE}] = { start = now, duration = 1800 }; ${advance(1)}; cooldowns[${MAJOR_SOULSTONE}] = nil; ${advance(1)}`;
    expect(flashes(run(party, reused))).toEqual(["Soulstone ready: Pia (Priest)", "Soulstone ready: Pia (Priest)"]);
    const second = run(party, `clear(); ${IN_COMBAT}; combat = false; fire("PLAYER_REGEN_ENABLED"); ${IN_COMBAT}`);
    expect(flashes(second)).toEqual(["Soulstone ready: Pia (Priest)", "Soulstone ready: Pia (Priest)"]);
  });

  it("counts down your stone on a groupmate about to run out, once per mark", () => {
    const lines = run(party, `clear(); ${ON_BOB("now + 125")}; ${IN_COMBAT}; ${advance(6)}; ${advance(1)}; ${advance(60)}; ${advance(50)}; ${advance(5)}; ${advance(1)}; ${BANNER}`);
    expect(flashes(lines)).toEqual(["Soulstone on Bob runs out in 1:59!", "Soulstone on Bob runs out in 0:58!", "Soulstone on Bob runs out in 0:03!"]);
    expect(banner(lines)).toBe("Soulstone on Bob: 0:02|");
    expect(flashes(run(party, `clear(); ${ON_BOB("now + 700")}; ${IN_COMBAT}; ${advance(30)}`))).toEqual([]);
  });

  it("reads the cooldown, usability and aura of a stone only as far as the client shows them", () => {
    expect(flashes(run(party, `clear(); cooldowns[${MAJOR_SOULSTONE}] = { start = SECRET, duration = SECRET }; ${IN_COMBAT}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(party, `clear(); unusable[${MAJOR_SOULSTONE}] = true; ${IN_COMBAT}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(party, `clear(); units.party1.secret = true; ${IN_COMBAT}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(party, `clear(); GetItemCooldown = nil; C_Container.GetItemCooldown = function() error("blocked in combat") end; ${IN_COMBAT}; ${advance(1)}`))).toEqual([]);
    // Back in view later: it speaks then, once.
    const later = run(party, `clear(); units.party1.secret = true; ${IN_COMBAT}; ${advance(1)}; units.party1.secret = false; ${advance(1)}; ${advance(1)}`);
    expect(flashes(later)).toEqual(["Soulstone ready: Pia (Priest)"]);
  });

  it("stays quiet out of combat, for other classes and low levels, with the setting off, and while dead", () => {
    expect(flashes(run(party, `clear(); ${advance(1)}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(`${party}; units.player = unit("MAGE", 60, "Me")`, `clear(); ${IN_COMBAT}`))).toEqual([]);
    expect(flashes(run(`${party}; units.player.level = 15`, `clear(); ${IN_COMBAT}`))).toEqual([]);
    expect(flashes(run(party, `clear(); SlashCmdList.MGABUFFS("stonecombat off"); clear(); ${IN_COMBAT}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(party, `clear(); units.player.dead = true; ${IN_COMBAT}`))).toEqual([]);
  });

  it("says nothing with no stone in your bags", () => {
    expect(flashes(run(`${party}; bags[0] = nil`, `clear(); ${IN_COMBAT}`))).toEqual([]);
  });
});

describe("MGA Buffs combat settings", () => {
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;
  const slash = (msg: string): string => `SlashCmdList.MGABUFFS(${JSON.stringify(msg)})`;

  it("turns the combat alerts off and on from the slash command, with on|off or as a toggle", () => {
    const lines = run(quiet, `clear(); ${slash("demonalert off")}; ${slash("demonalert off")}; ${slash("demonalert")}; ${slash("stonecombat off")}; ${slash("sound off")}; ${slash("sound on")}`);
    expect(lines.filter((l) => l.startsWith("chat: "))).toEqual([
      "chat: MGA Buffs: demonalert reminders off.",
      "chat: MGA Buffs: demonalert reminders off.",
      "chat: MGA Buffs: demonalert reminders on.",
      "chat: MGA Buffs: stonecombat reminders off.",
      "chat: MGA Buffs: sound and mid-screen flash off.",
      "chat: MGA Buffs: sound and mid-screen flash on.",
    ]);
  });

  it("keeps the settings window in step with the shortcuts, and the shortcuts with the window", () => {
    const lines = run(
      quiet,
      `${slash("demonalert off")}; ${slash("demonlead 45")}; ${slash("stonelead 200")}
       DEFAULT_CHAT_FRAME:AddMessage("a=" .. tostring(MGABuffsOptions_demonalert:GetChecked()) .. " " .. MGABuffsOptions_demonLeadText.text .. " " .. MGABuffsOptions_stoneLeadText.text)
       click(MGABuffsOptions_demonalert); click(MGABuffsOptions_stonecombat); click(MGABuffsOptions_demonPlus); click(MGABuffsOptions_stoneMinus)
       DEFAULT_CHAT_FRAME:AddMessage("b=" .. tostring(MGABuffsSettings.demonalert) .. " " .. tostring(MGABuffsSettings.stonecombat) .. " " .. MGABuffsSettings.demonlead .. " " .. MGABuffsSettings.stonelead)`,
    );
    expect(lines.filter((l) => l.startsWith("chat: a=") || l.startsWith("chat: b="))).toEqual(["chat: a=false 45 seconds 200 seconds", "chat: b=true false 50 195"]);
  });

  it("keeps the steppers inside their ranges and rejects a bad stone lead", () => {
    const lines = run(quiet, `for _ = 1, 30 do click(MGABuffsOptions_demonMinus) end; for _ = 1, 200 do click(MGABuffsOptions_stonePlus) end
      DEFAULT_CHAT_FRAME:AddMessage("r=" .. MGABuffsSettings.demonlead .. " " .. MGABuffsSettings.stonelead); ${slash("stonelead 10")}`);
    expect(lines.slice(-2)).toEqual(["chat: r=10 600", "chat: MGA Buffs: give a number of seconds from 30 to 600, like /mgabuffs stonelead 30."]);
  });

  it("mentions the combat alerts in status, and starts everything on", () => {
    const lines = run(quiet, `clear(); ${slash("status")}`);
    expect(lines.slice(-1)[0]).toBe("chat: MGA Buffs: in combat: Subjugate Demon countdown on (from 30 s), Soulstone alerts on (expiring from 120 s), Mycosis alert on.");
  });

  it("moves the combat banner with the list and puts it back with Reset", () => {
    const saved = run(quiet, `MGABuffsAlertFrame.point = { "LEFT", "LEFT", 40, 12 }; MGABuffsAlertFrame.scripts.OnDragStop(MGABuffsAlertFrame); DEFAULT_CHAT_FRAME:AddMessage(table.concat(MGABuffsSettings.alertPoint, ","))`);
    expect(saved.slice(-1)[0]).toBe("chat: LEFT,LEFT,40,12");
    const reset = run(quiet, `MGABuffsSettings.alertPoint = { "LEFT", "LEFT", 40, 12 }; click(MGABuffsOptions_reset); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.alertPoint) .. " " .. table.concat(MGABuffsAlertFrame.point, ","))`);
    expect(reset.slice(-1)[0]).toBe("chat: nil TOP,TOP,0,-260");
    const unlocked = run(quiet, `clear(); click(MGABuffsOptions_unlock); ${BANNER}`);
    expect(banner(unlocked)).toBe("MGA Buffs combat alerts: drag me, then lock|");
  });
});

describe("MGA Buffs Mycosis", () => {
  const SELF = "MYCOSIS: move out of the group, then get dispelled!";
  const quiet = `${ARMORED}; ${FED}; units.player.level = 15`;
  const IN_COMBAT = 'combat = true; fire("PLAYER_REGEN_DISABLED")';
  const advance = (seconds: number): string => `now = now + ${seconds}; tick()`;
  const sick = (unit: string, extra = "spellId = 1258971"): string => `units.${unit}.debuffs = { buff("Mycosis", now + 300, { ${extra} }) }`;
  const raid = `${quiet}; group = "party"; units.party1 = unit("WARRIOR", 60, "Bob"); units.party2 = unit("ROGUE", 60, "Ann")`;
  const as = (cls: string): string => `${raid}; units.player.class = "${cls}"; units.player.buffs = { buff("Inner Fire", now + 900) }`;

  it("shouts once, loud, and keeps a banner up in combat while you have it", () => {
    const lines = run(quiet, `clear(); ${IN_COMBAT}; ${sick("player")}; fire("UNIT_AURA", "player"); ${advance(1)}; ${advance(5)}; ${BANNER}`);
    expect(flashes(lines)).toEqual([SELF]);
    expect(sounds(lines)).toBe(1);
    expect(banner(lines)).toBe(`${SELF}|`);
  });

  it("clears when it is gone, and shouts again when a mushroom patch gives it back", () => {
    const lines = run(quiet, `clear(); ${sick("player")}; ${advance(1)}; units.player.debuffs = {}; ${advance(1)}; ${BANNER}; ${sick("player")}; ${advance(1)}`);
    expect(banner(lines)).toBe("|");
    expect(flashes(lines)).toEqual([SELF, SELF]);
  });

  it("matches by spell id in any language, and by name when the id differs", () => {
    expect(flashes(run(quiet, `clear(); units.player.debuffs = { buff("Mykose", now + 300, { spellId = 1258971 }) }; ${advance(1)}`))).toEqual([SELF]);
    expect(flashes(run(quiet, `clear(); ${sick("player", "spellId = 5")}; ${advance(1)}`))).toEqual([SELF]);
    expect(flashes(run(quiet, `clear(); units.player.debuffs = { buff("Spore Cloud", now + 30, { spellId = 1290054 }) }; ${advance(1)}`))).toEqual([]);
  });

  it("still sees it when another debuff on you is hidden", () => {
    const debuffs = `units.player.debuffs = { buff(SECRET), buff("Mycosis", now + 300, { spellId = 1258971 }) }`;
    expect(flashes(run(quiet, `clear(); ${debuffs}; ${advance(1)}`))).toEqual([SELF]);
  });

  it("goes by the disease type in Hyjal Summit when the game hides the name", () => {
    const unnamed = (type: string): string => `units.player.debuffs = { buff(SECRET, now + 300, { dispelName = ${type} }) }; ${advance(1)}`;
    const hyjal = `${quiet}; instanceMap = 2981`;
    expect(flashes(run(hyjal, `clear(); ${unnamed('"Disease"')}`))).toEqual([SELF]);
    expect(flashes(run(hyjal, `clear(); ${unnamed('"Magic"')}`))).toEqual([]);
    expect(flashes(run(hyjal, `clear(); ${unnamed("SECRET")}`))).toEqual([]);
    expect(flashes(run(quiet, `clear(); ${unnamed('"Disease"')}`))).toEqual([]);
    // A disease it can name is not Mycosis.
    expect(flashes(run(hyjal, `clear(); units.player.debuffs = { buff("Spore Cloud", now + 30, { dispelName = "Disease" }) }; ${advance(1)}`))).toEqual([]);
  });

  it("says once, in Hyjal Summit only, that it can't see hidden debuffs", () => {
    const hidden = `units.player.debuffs = { buff(SECRET) }; ${advance(1)}; ${advance(1)}`;
    const told = (lines: string[]): string[] => lines.filter((l) => l.includes("Mycosis alert can't see"));
    expect(told(run(`${quiet}; instanceMap = 2981`, `clear(); ${hidden}`))).toHaveLength(1);
    expect(told(run(quiet, `clear(); ${hidden}`))).toEqual([]);
    expect(flashes(run(`${quiet}; instanceMap = 2981`, `clear(); ${hidden}`))).toEqual([]);
  });

  it("doesn't shout a second time when the debuffs are hidden for a while", () => {
    const lines = run(quiet, `clear(); ${sick("player")}; ${advance(1)}; units.player.secret = true; ${advance(1)}; units.player.secret = false; ${advance(1)}`);
    expect(flashes(lines).filter((f) => f === SELF)).toHaveLength(1);
  });

  it.each(["PRIEST", "PALADIN", "SHAMAN"])("lists groupmates who have it for a %s, to cure once they're clear", (cls) => {
    const lines = run(as(cls), `clear(); ${IN_COMBAT}; ${sick("party1")}; ${advance(1)}; ${advance(1)}; ${BANNER}`);
    const text = "Mycosis on Bob: cure once they're clear of the group";
    expect(flashes(lines)).toEqual([text]);
    expect(banner(lines)).toBe(`${text}|`);
    const both = run(as(cls), `clear(); ${sick("party1")}; ${advance(1)}; ${sick("party2")}; ${advance(1)}`);
    expect(flashes(both).slice(-1)).toEqual(["Mycosis on Bob, Ann: cure once they're clear of the group"]);
  });

  it("shows a curer who has it too both lines", () => {
    const lines = run(as("PRIEST"), `clear(); ${sick("player")}; ${sick("party1")}; ${advance(1)}; ${BANNER}`);
    expect(banner(lines)).toBe(`${SELF}|Mycosis on Bob: cure once they're clear of the group`);
  });

  it.each(["WARLOCK", "DRUID", "MAGE", "HUNTER", "WARRIOR", "ROGUE"])("never lists groupmates for a %s", (cls) => {
    expect(flashes(run(as(cls), `clear(); ${IN_COMBAT}; ${sick("party1")}; ${advance(1)}`))).toEqual([]);
  });

  it("doesn't list groupmates for a curer who hasn't learned a cure, or ones who are dead", () => {
    const unlearned = `${as("PRIEST")}; knownSpells[528] = false; knownSpells[552] = false`;
    expect(flashes(run(unlearned, `clear(); ${sick("party1")}; ${advance(1)}`))).toEqual([]);
    expect(flashes(run(as("PRIEST"), `clear(); ${sick("party1")}; units.party1.dead = true; ${advance(1)}`))).toEqual([]);
  });

  it("turns off from the slash command and its checkbox, and stays quiet while you are dead", () => {
    const then = `${sick("player")}; ${advance(1)}; ${BANNER}`;
    for (const off of ['SlashCmdList.MGABUFFS("mycosis off")', "click(MGABuffsOptions_mycosis)"]) {
      const lines = run(quiet, `${off}; clear(); ${then}`);
      expect(flashes(lines)).toEqual([]);
      expect(banner(lines)).toBe("|");
    }
    expect(flashes(run(quiet, `clear(); units.player.dead = true; ${then}`))).toEqual([]);
  });

  it("plays a test of the alert on request without changing the setting", () => {
    const lines = run(quiet, `clear(); SlashCmdList.MGABUFFS("mycosis test"); DEFAULT_CHAT_FRAME:AddMessage(tostring(MGABuffsSettings.mycosis))`);
    expect(flashes(lines)).toEqual([SELF]);
    expect(lines.slice(-1)[0]).toBe("chat: true");
  });
});

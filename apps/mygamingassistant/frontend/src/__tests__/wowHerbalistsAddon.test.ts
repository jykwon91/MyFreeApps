import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import coreLua from "../../addon/MGAHerbalists/Core.lua?raw";
import hubLua from "../../addon/MGAHub/MGAHub.lua?raw";
import addonLua from "../../addon/MGAHerbalists/MGAHerbalists.lua?raw";
import addonToc from "../../addon/MGAHerbalists/MGAHerbalists.toc?raw";
import { herbalistsAddonZip } from "@/games/wow-forever/lib/herbalistsAddon/herbalistsAddonZip";
import { HUB_ZIP_PATHS } from "@/test/addonLua/hubZipPaths";
import { runAddonLua } from "@/test/addonLua/runAddonLua";
import { WOW_HERBALISTS_STUBS } from "@/test/addonLua/wowHerbalistsStubs.lua";

const plain = (lines: string[]): string[] => lines.map((l) => l.replace(/\|c[0-9a-f]{8}|\|r/g, ""));

/** Loads the addon the way its .toc does, logs in, runs `scenario`; returns what the stubs recorded. */
function run(scenario: string): string[] {
  return plain(
    runAddonLua(
      [
        ["MGAHub.lua", hubLua],
        ["Core.lua", coreLua],
        ["MGAHerbalists.lua", addonLua],
        ["scenario", `fire("PLAYER_LOGIN"); ${scenario}`],
      ],
      WOW_HERBALISTS_STUBS,
    ),
  );
}

const say = (expr: string): string => `table.insert(out, "v: " .. tostring(${expr}))`;
const values = (lines: string[]): string[] => lines.filter((l) => l.startsWith("v: ")).map((l) => l.slice(3));
const chat = (lines: string[]): string[] => lines.filter((l) => l.startsWith("chat: MGA Herbalists: ")).map((l) => l.slice(22));
const tips = (lines: string[]): string[] => lines.filter((l) => l.startsWith("tip: ")).map((l) => l.slice(5));

/** Spell IDs of every rank of the gathering cast, from Spell/SpellEffect (OPEN_LOCK, lock type 2). */
const GATHER_IDS = [2366, 2368, 2369, 2371, 3570, 11993];
const PLAYER = (guid: string, name: string, faction: string): string =>
  `{ guid = "${guid}", name = "${name}", faction = "${faction}" }`;
const code = (source: string): string =>
  source.split(/\r?\n/).filter((line) => !line.trim().startsWith("--")).join("\n");

describe("MGA Herbalists files", () => {
  it("loads from its toc on the Forever interface, after MGA Hub", () => {
    expect(addonToc).toContain("## Interface: 16001");
    expect(addonToc).toContain("## Dependencies: MGAHub");
    expect(addonToc).toContain("## SavedVariables: MGAHerbalistsDB");
    expect(addonToc.trim().split(/\r?\n/).slice(-2)).toEqual(["Core.lua", "MGAHerbalists.lua"]);
  });

  it("zips the addon inside its folder, MGA Hub beside it", () => {
    const files = unzipSync(herbalistsAddonZip());
    expect(Object.keys(files).sort()).toEqual(
      ["MGAHerbalists/", "MGAHerbalists/Core.lua", "MGAHerbalists/MGAHerbalists.lua", "MGAHerbalists/MGAHerbalists.toc", ...HUB_ZIP_PATHS].sort(),
    );
    expect(strFromU8(files["MGAHerbalists/Core.lua"])).toBe(coreLua);
  });

  it("never touches the combat log, which Forever hides from addons", () => {
    for (const source of [coreLua, addonLua]) expect(code(source)).not.toMatch(/COMBAT_LOG|CombatLog|COMBATLOG/);
    const lines = run(`for _, f in ipairs(hubFrames) do for e in pairs(f.events) do table.insert(out, "e: " .. e) end end`);
    const events = lines.filter((l) => l.startsWith("e: ")).map((l) => l.slice(3));
    expect(events).toEqual(expect.arrayContaining(["UNIT_SPELLCAST_START", "PLAYER_TARGET_CHANGED", "UPDATE_MOUSEOVER_UNIT", "NAME_PLATE_UNIT_ADDED"]));
    expect(events.filter((e) => e.includes("COMBAT_LOG"))).toEqual([]);
  });
});

describe("MGA Herbalists spell matching", () => {
  it("matches every rank of the gathering cast by spell ID, and nothing else", () => {
    const lines = run(`
      for _, id in ipairs({${GATHER_IDS.join(",")}}) do ${say("MGAHerbalists.IsGatherSpell(id)")} end
      for _, id in ipairs({2372, 2373, 3571, 11994, 2383, 9134, 13614, 2575, 8613}) do ${say("MGAHerbalists.IsGatherSpell(id)")} end`);
    expect(values(lines)).toEqual([...GATHER_IDS.map(() => "true"), ...Array(9).fill("false")]);
  });

  it("matches the English names (Classic's Herb Gathering, Forever's Herbalism) when no ID is given", () => {
    const lines = run(`
      ${say('MGAHerbalists.IsGatherSpell(nil, "Herb Gathering")')} ${say('MGAHerbalists.IsGatherSpell(nil, "Herbalism")')}
      ${say('MGAHerbalists.IsGatherSpell(nil, "Mining")')} ${say("MGAHerbalists.IsGatherSpell(nil, nil)")}`);
    expect(values(lines)).toEqual(["true", "true", "false", "false"]);
  });

  it("learns the game's own spelling from the spell IDs at login", () => {
    const lines = run(`
      spellNames = { [2366] = "Kräutersammeln" }
      MGAHerbalists.LearnNames()
      ${say('MGAHerbalists.IsGatherSpell(nil, "Kräutersammeln")')}`);
    expect(values(lines)).toEqual(["true"]);
  });

  it("skips a spell ID or name the client hides", () => {
    const lines = run(`
      secretValues[2366] = true; secretValues["Herbalism"] = true
      ${say("MGAHerbalists.IsGatherSpell(2366)")} ${say('MGAHerbalists.IsGatherSpell(nil, "Herbalism")')}`);
    expect(values(lines)).toEqual(["false", "false"]);
  });
});

describe("MGA Herbalists alerts", () => {
  it("names a Horde herbalist on a nameplate, once, with a chat line, a banner and a sound", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")})
      startCast("nameplate1", 2366); startCast("nameplate1", 2366)
      ${say("MGAHerbalistsBannerText.text")} ${say("sounds")} ${say("MGAHerbalistsBanner.shownFlag")}`);
    expect(chat(lines)).toEqual(["Gorak (Horde) is gathering herbs: an herbalist"]);
    expect(values(lines)).toEqual(["Gorak (Horde) is gathering herbs: an herbalist", "1", "true"]);
  });

  it("names an Alliance herbalist the same way", () => {
    const lines = run(`sight("nameplate1", ${PLAYER("P2", "Aldric", "Alliance")}); startCast("nameplate1", 3570)`);
    expect(chat(lines)).toEqual(["Aldric (Alliance) is gathering herbs: an herbalist"]);
  });

  it("falls back to the race the GUID belongs to when the unit gives no faction", () => {
    const lines = run(`
      people.P3 = { raceFile = "Tauren" }; people.P4 = { raceFile = "NightElf" }; people.P5 = {}
      sight("nameplate1", { guid = "P3", name = "Baine" }); startCast("nameplate1", 2366)
      sight("nameplate2", { guid = "P4", name = "Tyr" }); startCast("nameplate2", 2366)
      sight("nameplate3", { guid = "P5", name = "Mystery" }); startCast("nameplate3", 2366)`);
    expect(chat(lines)).toEqual([
      "Baine (Horde) is gathering herbs: an herbalist",
      "Tyr (Alliance) is gathering herbs: an herbalist",
      "Mystery (faction unknown) is gathering herbs: an herbalist",
    ]);
  });

  it("notices a player already mid-cast when you target them or mouse over them", () => {
    const lines = run(`
      sight("target", { guid = "P6", name = "Mid", faction = "Horde", casting = { name = "Herb Gathering", spellID = 2368 } })
      sight("mouseover", { guid = "P7", name = "Hover", faction = "Alliance", casting = { name = "Herbalism" } })`);
    expect(chat(lines)).toEqual(["Mid (Horde) is gathering herbs: an herbalist", "Hover (Alliance) is gathering herbs: an herbalist"]);
  });

  it("ignores NPCs, yourself, other casts and a hidden unit", () => {
    const lines = run(`
      units.nameplate1 = { guid = "Creature-1", name = "Bush", player = false }; startCast("nameplate1", 2366)
      units.player = { guid = me, name = "Me" }; startCast("player", 2366)
      units.nameplate2 = ${PLAYER("P8", "Mage", "Horde")}; startCast("nameplate2", 133)
      startCast("nameplate9", 2366)
      secretValues.P9 = true; units.nameplate3 = { guid = "P9", name = "Hidden" }; startCast("nameplate3", 2366)
      ${say("next(MGAHerbalistsDB.seen)")}`);
    expect(chat(lines)).toEqual([]);
    expect(values(lines)).toEqual(["nil"]);
  });

  it("stays quiet when off, and the sound can be turned off alone", () => {
    const lines = run(`
      SlashCmdList.MGAHERBALISTS("off")
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 2366)
      SlashCmdList.MGAHERBALISTS("on"); SlashCmdList.MGAHERBALISTS("sound off")
      startCast("nameplate1", 2366)
      ${say("sounds")}`);
    expect(chat(lines).filter((l) => l.includes("gathering"))).toHaveLength(1);
    expect(values(lines)).toEqual(["0"]);
  });
});

describe("MGA Herbalists memory", () => {
  const KEY = '["Gorak-Faerlina"]';

  it("remembers name-realm, faction, time and zone, and updates one entry instead of adding another", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 2366)
      clock = clock + 5; zone = "Duskwood"; startCast("nameplate1", 2368)
      local e = MGAHerbalistsDB.seen${KEY}
      ${say("e.name")} ${say("e.faction")} ${say("e.seen")} ${say("e.zone")}
      local n = 0; for _ in pairs(MGAHerbalistsDB.seen) do n = n + 1 end; ${say("n")}`);
    expect(values(lines)).toEqual(["Gorak", "Horde", "1005", "Duskwood - Goldshire", "1"]);
  });

  it("keeps players from another realm apart from a namesake and shows the realm", () => {
    const lines = run(`
      sight("nameplate1", { guid = "P1", name = "Gorak", realm = "Mograine", faction = "Horde" }); startCast("nameplate1", 2366)
      sight("nameplate2", ${PLAYER("P2", "Gorak", "Alliance")}); startCast("nameplate2", 2366)`);
    expect(chat(lines)).toEqual(["Gorak-Mograine (Horde) is gathering herbs: an herbalist", "Gorak (Alliance) is gathering herbs: an herbalist"]);
  });

  it("announces a known herbalist again only after the alert delay", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 2366)
      clock = clock + MGAHerbalists.ALERT_AGAIN - 1; startCast("nameplate1", 2366)
      clock = clock + 1; startCast("nameplate1", 2366)`);
    expect(chat(lines)).toHaveLength(2);
  });

  it("forgets an herbalist after the expiry and keeps the newest when over the cap", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "Old", "Horde")}); startCast("nameplate1", 2366)
      clock = clock + MGAHerbalists.EXPIRE_AFTER + 1
      ${say("MGAHerbalists.Lookup('nameplate1', clock)")} ${say("#MGAHerbalists.List(clock)")}
      sight("nameplate2", ${PLAYER("P2", "New", "Alliance")}); startCast("nameplate2", 2366)
      ${say("MGAHerbalistsDB.seen['Old-Faerlina']")}
      MGAHerbalists.MAX_ENTRIES = 3
      for i = 1, 4 do
        clock = clock + 1
        sight("nameplate" .. (i + 2), { guid = "X" .. i, name = "Extra" .. i, faction = "Horde" }); startCast("nameplate" .. (i + 2), 2366)
      end
      local n = 0; for _ in pairs(MGAHerbalistsDB.seen) do n = n + 1 end; ${say("n")}
      ${say("MGAHerbalistsDB.seen['New-Faerlina']")} ${say("MGAHerbalistsDB.seen['Extra4-Faerlina'] ~= nil")}`);
    expect(values(lines)).toEqual(["nil", "0", "nil", "3", "nil", "true"]);
  });

  it("lists newest first and clears", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "First", "Horde")}); startCast("nameplate1", 2366)
      clock = clock + 1; sight("nameplate2", ${PLAYER("P2", "Second", "Alliance")}); startCast("nameplate2", 2366)
      SlashCmdList.MGAHERBALISTS("list"); SlashCmdList.MGAHERBALISTS("clear"); SlashCmdList.MGAHERBALISTS("list")`);
    expect(chat(lines).slice(2)).toEqual([
      "2 herbalists seen, newest first:",
      "Second (Alliance) in Elwynn Forest - Goldshire",
      "First (Horde) in Elwynn Forest - Goldshire",
      "forgot every herbalist.",
      "nobody seen gathering herbs yet.",
    ]);
  });
});

describe("MGA Herbalists watching nearby players", () => {
  const plates = say('cvars.nameplateShowFriendlyPlayers .. cvars.nameplateShowEnemies');

  it("turns player nameplates on in the world and puts them back in an instance or when off", () => {
    const lines = run(`
      fire("PLAYER_ENTERING_WORLD"); ${plates}
      instanceType = "party"; fire("PLAYER_ENTERING_WORLD"); ${plates}
      instanceType = "none"; fire("PLAYER_ENTERING_WORLD"); ${plates}
      SlashCmdList.MGAHERBALISTS("plates off"); ${plates}`);
    expect(values(lines)).toEqual(["11", "01", "11", "01"]);
  });

  it("waits for combat to end before changing them", () => {
    const lines = run(`
      inCombat = true; fire("PLAYER_ENTERING_WORLD"); ${plates}
      inCombat = false; fire("PLAYER_REGEN_ENABLED"); ${plates}`);
    expect(values(lines)).toEqual(["01", "11"]);
  });

  it("tallies the casts it hears, yours and other players', without names", () => {
    const lines = run(`
      units.player = { guid = me, name = "Me" }; startCast("player", 2366)
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 133); startCast("nameplate1", 133)
      ${say("MGAHerbalistsDB.heard.own[2366]")} ${say("MGAHerbalistsDB.heard.others[133]")}`);
    expect(values(lines)).toEqual(["true", "2"]);
  });

  it("stays quiet in a raid but still remembers", () => {
    const lines = run(`
      instanceType = "raid"; sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 2366)
      ${say("#MGAHerbalists.List(clock)")} ${say("sounds")}`);
    expect(chat(lines)).toEqual([]);
    expect(values(lines)).toEqual(["1", "0"]);
  });
});

describe("MGA Herbalists tooltip", () => {
  it("adds one Herbalist line to a remembered player's tooltip, and none to anyone else", () => {
    const lines = run(`
      sight("nameplate1", ${PLAYER("P1", "Gorak", "Horde")}); startCast("nameplate1", 2366)
      units.mouseover = ${PLAYER("P1", "Gorak", "Horde")}; hover("mouseover"); GameTooltip.scripts.OnTooltipSetUnit(GameTooltip)
      units.nameplate2 = ${PLAYER("P2", "Other", "Horde")}; hover("nameplate2")`);
    expect(tips(lines)).toEqual(["Herbalist"]);
  });
});

describe("MGA Herbalists help", () => {
  it("says plainly that it cannot know in advance, and what it can see", () => {
    const lines = run('SlashCmdList.MGAHERBALISTS("")');
    expect(chat(lines)[0]).toContain("can't be read");
    expect(chat(lines)[0]).toContain("never knows in advance");
    expect(chat(lines)[0]).toContain("target, mouseover, a nameplate or in your group");
  });
});

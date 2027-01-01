import { describe, expect, it } from "vitest";
import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS, RESIST_SCHOOLS } from "../wow/data/guild/guildResistConfig";
import { RESIST_FIGHT_BY_SCHOOL, RESIST_FIGHTS } from "../wow/data/guild/resistFightsData";
import { loadResistFights } from "../wow/lib/guild/sim/loadResistFights";
import { resistFightBySchool } from "../wow/lib/guild/sim/resistFightBySchool";
import { HELP_SCHOOL_PARAM, HELP_VIEW_PARAM, resistRouteFromParams, withResistRoute } from "../wow/lib/guild/resistParams";

describe("the resistance schools", () => {
  it("are the fights' schools, in the file's order, each with a chip label", () => {
    expect([...RESIST_SCHOOLS]).toEqual(RESIST_FIGHTS.schools.map((fight) => fight.school));
    expect(Object.keys(RESIST_SCHOOL_LABELS)).toEqual([...RESIST_SCHOOLS]);
  });

  it("index the fights by school", () => {
    expect(RESIST_FIGHT_BY_SCHOOL.nature).toBe(RESIST_FIGHTS.schools[1]);
    expect(resistFightBySchool(RESIST_FIGHTS).frost.boss).toBe(RESIST_FIGHTS.schools[2].boss);
  });

  it("load from the file on request, once", async () => {
    const fights = await loadResistFights();
    expect(fights.schools.map((fight) => fight.school)).toEqual([...RESIST_SCHOOLS]);
    expect(await loadResistFights()).toBe(fights);
  });
});

describe("the resistance words the website and the phone share", () => {
  const [wrath, elemental] = RESIST_FIGHT_BY_SCHOOL.fire.hits;

  it("write a boss spell's damage, and who takes it only when that is the tank", () => {
    expect(GUILD_RESIST_TEXT.hitLine(wrath.name, wrath.min, wrath.max, false)).toBe("Wrath of Ragnaros: 1,000 damage");
    expect(GUILD_RESIST_TEXT.hitLine(elemental.name, elemental.min, elemental.max, true)).toBe("Elemental Fire: 2,160 to 2,640 damage (tank only)");
  });

  it("write where a number comes from, and what names the list of cards", () => {
    expect(GUILD_RESIST_TEXT.sourceLine("Spell", "Source.", "Cadence.")).toBe("Spell: Source. Cadence.");
    expect(GUILD_RESIST_TEXT.upgradesLabel(3)).toBe("3 resistance upgrades");
  });
});

describe("the view in the route", () => {
  const route = (search: string) => resistRouteFromParams(new URLSearchParams(search));

  it("is the usual cards unless the link says resist, whatever else it names", () => {
    expect(route("")).toEqual({ isResist: false, school: "fire", unknownSchool: null });
    expect(route("help_view=cards&help_school=frost")).toEqual({ isResist: false, school: "fire", unknownSchool: null });
  });

  it("opens the school the link names", () => {
    expect(route("help_view=resist&help_school=frost")).toEqual({ isResist: true, school: "frost", unknownSchool: null });
  });

  it("falls back to the first school for none or an unknown one, and says which was named", () => {
    expect(route("help_view=resist")).toEqual({ isResist: true, school: "fire", unknownSchool: null });
    expect(route("help_view=resist&help_school=")).toEqual({ isResist: true, school: "fire", unknownSchool: null });
    expect(route("help_view=resist&help_school=shadow")).toEqual({ isResist: true, school: "fire", unknownSchool: "shadow" });
  });

  it("matches a school in any case, and cuts a long unknown one to the search's 60 characters when it is echoed", () => {
    expect(route("help_view=resist&help_school=Frost")).toEqual({ isResist: true, school: "frost", unknownSchool: null });
    expect(route("help_view=resist&help_school=NATURE")).toEqual({ isResist: true, school: "nature", unknownSchool: null });
    expect(route(`help_view=resist&help_school=${"x".repeat(200)}`)).toEqual({ isResist: true, school: "fire", unknownSchool: "x".repeat(60) });
  });

  it("writes both params for the resistance view, even for the first school, and neither for the cards, keeping the rest", () => {
    const open = withResistRoute(new URLSearchParams("tab=help&help_type=gear"), { isResist: true, school: "fire" });
    expect(open.toString()).toBe(`tab=help&help_type=gear&${HELP_VIEW_PARAM}=resist&${HELP_SCHOOL_PARAM}=fire`);
    expect(withResistRoute(open, { isResist: false, school: "nature" }).toString()).toBe("tab=help&help_type=gear");
  });
});

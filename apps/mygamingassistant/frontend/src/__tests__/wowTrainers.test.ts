import { describe, expect, it } from "vitest";
import servicesJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicServices.json";
import zonesJson from "@mygamingassistant/api-client/wow/data/worldMap/zones.json";
import warlockClassic from "@mygamingassistant/api-client/wow/data/spellbook/classic/warlock.json";
import warlockFile from "@mygamingassistant/api-client/wow/data/spellbook/warlock.json";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { PROFESSION_GROUPS } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { findTrainerSubject, TRAINER_SUBJECT_GROUPS } from "@mygamingassistant/api-client/wow/data/trainers/trainerSubjects";
import { PROFESSION_SERVICE_TAG, UNLOCK_TAGS } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { decodeSpellbook } from "@mygamingassistant/api-client/wow/lib/spellbook/decodeSpellbook";
import { demonUnlocks, levelUnlocks, splitAtLevel } from "@mygamingassistant/api-client/wow/lib/trainers/levelUnlocks";
import { professionRankSteps } from "@mygamingassistant/api-client/wow/lib/trainers/professionRankSteps";
import { rankFacts } from "@mygamingassistant/api-client/wow/lib/trainers/rankFacts";
import { parseTrainerParam, selectedTrainerName } from "@mygamingassistant/api-client/wow/lib/trainers/selectedTrainer";
import { unlockTags } from "@mygamingassistant/api-client/wow/lib/trainers/unlockTags";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { SpellbookClassicFile } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookClassicFile";
import type { SpellbookFile } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFile";
import type { TrainerServiceRow } from "@mygamingassistant/api-client/wow/types/trainers/trainerServiceRow";
import type { TrainerServices } from "@mygamingassistant/api-client/wow/types/trainers/trainerServices";

const SERVICES = {
  rows: servicesJson.rows as unknown as readonly TrainerServiceRow[],
  zones: zonesJson.zones,
} as TrainerServices;
const WARLOCK = decodeSpellbook(warlockFile as unknown as SpellbookFile, warlockClassic as unknown as SpellbookClassicFile);
const LADDER = levelUnlocks(WARLOCK);

describe("trainers picker", () => {
  it("lists all nine classes, then every profession the Professions page has", () => {
    expect(TRAINER_SUBJECT_GROUPS.map((g) => g.label)).toEqual(["Classes", ...PROFESSION_GROUPS.map((g) => g.label)]);
    expect(TRAINER_SUBJECT_GROUPS[0].subjects.map((s) => s.id)).toEqual(WOW_CLASSES.map((c) => c.id));
    expect(findTrainerSubject("mage")).toEqual({ kind: "class", id: "mage", label: "Mage" });
    expect(findTrainerSubject("firstaid")).toMatchObject({ kind: "profession", id: "firstaid" });
    expect(findTrainerSubject("nope")).toBeUndefined();
  });

  it("every class has trainers for some faction, and every profession for both", () => {
    for (const c of WOW_CLASSES) {
      const total =
        serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, c.id, "A").length + serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, c.id, "H").length;
      expect(total, c.id).toBeGreaterThan(0);
    }
    for (const [profession, tag] of Object.entries(PROFESSION_SERVICE_TAG)) {
      expect(serviceTrainers(SERVICES, SERVICE_KIND.professionTrainer, tag, "A").length, profession).toBeGreaterThan(0);
      expect(serviceTrainers(SERVICES, SERVICE_KIND.professionTrainer, tag, "H").length, profession).toBeGreaterThan(0);
    }
  });
});

describe("serviceTrainers", () => {
  it("keeps your faction and neutral NPCs, capitals first", () => {
    const mages = serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, "mage", "A");
    const firstTown = mages.findIndex((t) => !t.city);
    expect(firstTown).toBeGreaterThan(0);
    expect(mages.slice(firstTown).every((t) => !t.city)).toBe(true);
    expect(mages.map((t) => t.name)).toEqual(expect.arrayContaining(["Elsharin"]));
    const hordeMages = serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, "mage", "H").map((t) => t.name);
    expect(hordeMages).not.toContain("Elsharin");
  });

  it("names a town trainer's area as 'subzone, zone'", () => {
    const warlocks = serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, "warlock", "H");
    expect(warlocks.find((t) => t.name === "Dhugru Gorelust")?.where).toBe("Razor Hill, Durotar");
  });

  it("has no Horde Paladin or Alliance Shaman trainer: Forever added those and the Classic data predates them", () => {
    expect(serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, "paladin", "H")).toEqual([]);
    expect(serviceTrainers(SERVICES, SERVICE_KIND.classTrainer, "shaman", "A")).toEqual([]);
  });

  it("lists demon trainers with no class tag", () => {
    expect(serviceTrainers(SERVICES, SERVICE_KIND.demonTrainer, null, "H").map((t) => t.name)).toContain("Kurgul");
  });
});

describe("levelUnlocks", () => {
  it("lists only levels with something to learn, lowest first, each level once", () => {
    const levels = LADDER.map((l) => l.level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(new Set(levels).size).toBe(levels.length);
    expect(LADDER.every((l) => l.unlocks.length > 0)).toBe(true);
    const six = LADDER.find((l) => l.level === 6);
    expect(six?.unlocks.map((u) => `${u.name} ${u.rank}`)).toEqual(expect.arrayContaining(["Life Tap Rank 1", "Shadow Bolt Rank 2"]));
  });

  it("leaves out talent-granted ranks", () => {
    const talentRanks = WARLOCK.spells.flatMap((s) => s.ranks).filter((r) => r.learnedBy === "talent").map((r) => r.spell);
    expect(talentRanks.length).toBeGreaterThan(0);
    const listed = new Set(LADDER.flatMap((l) => l.unlocks.map((u) => u.spell)));
    expect(talentRanks.some((s) => listed.has(s))).toBe(false);
  });

  it("splits at your level: below folds away, your level and up are ahead", () => {
    expect(splitAtLevel(LADDER, null)).toEqual({ passed: [], ahead: LADDER });
    const { passed, ahead } = splitAtLevel(LADDER, 6);
    expect(passed.map((l) => l.level)).toEqual([1, 4]);
    expect(ahead[0].level).toBe(6);
  });
});

describe("professionRankSteps", () => {
  it("crafting: Apprentice, then Journeyman / Expert / Artisan with skill, level and cap", () => {
    const steps = professionRankSteps("tailoring");
    expect(steps.map((s) => s.name)).toEqual(["Apprentice", "Journeyman", "Expert", "Artisan"]);
    expect(steps[0]).toMatchObject({ skill: "1", cap: 75 });
    expect(steps.map((s) => s.cap)).toEqual([75, 150, 225, 300]);
    expect(steps.slice(1).every((s) => s.craftingRank !== null)).toBe(true);
  });

  it("reads each rank as skill · level · cap, leaving out what it lacks", () => {
    const [apprentice, journeyman] = professionRankSteps("tailoring");
    expect(rankFacts(apprentice)).toBe("Skill 1 · cap 75");
    expect(rankFacts(journeyman)).toMatch(/^Skill \d+ · level \d+ · cap 150$/);
  });

  it("gathering ranks come from the gathering table", () => {
    expect(professionRankSteps("mining").map((s) => s.name)).toEqual(["Apprentice", "Journeyman", "Expert", "Artisan"]);
  });

  it("Cooking and Fishing use their guide's milestones", () => {
    for (const profession of ["cooking", "fishing"] as const) {
      const steps = professionRankSteps(profession);
      expect(steps[0].name, profession).toBe("Apprentice");
      expect(steps.length, profession).toBeGreaterThan(3);
      expect(steps.slice(1).every((s) => s.milestone !== null), profession).toBe(true);
    }
  });
});

describe("demonUnlocks", () => {
  const ladder = demonUnlocks(WARLOCK.demons);

  it("puts every demon ability rank at its Grimoire's level, each tagged with its demon", () => {
    const ranks = WARLOCK.demons.flatMap((d) => d.abilities.flatMap((a) => a.ranks));
    expect(ladder.flatMap((l) => l.unlocks)).toHaveLength(ranks.length);
    const levels = ladder.map((l) => l.level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const eight = ladder.find((l) => l.level === 8)?.unlocks.find((u) => u.name === "Firebolt");
    expect(eight).toMatchObject({ demon: "Imp", rank: "Rank 2", knownOnSummon: false, grimoire: true });
    const torment = ladder.find((l) => l.level === 10)?.unlocks.find((u) => u.name === "Torment");
    expect(torment).toMatchObject({ demon: "Voidwalker", knownOnSummon: true, grimoire: false });
  });

  it("is empty for a class with no demons, and class spells carry no demon", () => {
    expect(demonUnlocks([])).toEqual([]);
    expect(LADDER.flatMap((l) => l.unlocks).every((u) => u.demon === null && !u.knownOnSummon && !u.grimoire)).toBe(true);
  });
});

describe("the trainer query and a rank's trainers", () => {
  it("reads a trainer's NPC id from the query, and nothing else", () => {
    expect(parseTrainerParam("5159")).toBe(5159);
    expect(parseTrainerParam(null)).toBeNull();
    expect(parseTrainerParam("abc")).toBeNull();
    expect(parseTrainerParam("0")).toBeNull();
    expect(parseTrainerParam("-3")).toBeNull();
  });

  it("names a selected trainer from the profession's list, then a rank's trainers, then by their id", () => {
    const steps = professionRankSteps("tailoring");
    const rank = steps.map((step) => step.craftingRank?.trainers).find((t) => t?.kind === "list");
    if (rank?.kind !== "list") throw new Error("Tailoring has no trainer list");
    const ranked = rank.trainers.A[0];
    expect(selectedTrainerName(ranked.npcId, [], steps, "A")).toBe(ranked.name);
    expect(selectedTrainerName(ranked.npcId, [{ ...ranked, name: "From the list" }], steps, "A")).toBe("From the list");
    expect(selectedTrainerName(1, [], steps, "A")).toBe("Trainer 1");
  });
});

describe("the tags under an unlock", () => {
  const ROW = { demon: null, knownOnSummon: false, grimoire: false, learnedBy: null, races: [], levelClassic: false } as unknown as Parameters<typeof unlockTags>[0];
  it("is empty for a plain spell rank", () => {
    expect(unlockTags(ROW)).toEqual([]);
  });

  it("names the demon, how it is learned, who can and the Classic level, in that order", () => {
    const tags = unlockTags({ ...ROW, demon: "Imp", knownOnSummon: true, grimoire: true, learnedBy: "quest", races: ["Orc"], levelClassic: true } as typeof ROW);
    expect(tags).toEqual(["Imp", UNLOCK_TAGS.knownOnSummon, UNLOCK_TAGS.grimoire, UNLOCK_TAGS.quest, UNLOCK_TAGS.racesOnly(["Orc"]), UNLOCK_TAGS.classicLevel]);
  });
});

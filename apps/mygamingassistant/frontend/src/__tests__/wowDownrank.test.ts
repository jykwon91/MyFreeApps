import { describe, expect, it } from "vitest";
import spellsJson from "@mygamingassistant/api-client/wow/data/downrank/spells.json";
import { findClass, WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { DOWNRANK_PATH } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { classToolLinks } from "@mygamingassistant/api-client/wow/lib/classes/classToolLinks";
import {
  bestRanks,
  downrankFactor,
  downrankRow,
  downrankRows,
  levelsGained,
  macroLine,
  spellSeconds,
} from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import { defaultFamilyId, parseDownrankSettings, writeDownrankSettings } from "@mygamingassistant/api-client/wow/lib/downrank/downrankParams";
import { downrankClasses, familiesOfClass } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFamilies";
import { downrankFormulaPoints } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormulaPoints";
import { downrankRankFigures, downrankRankLevelLine, isBestRank } from "@mygamingassistant/api-client/wow/lib/downrank/downrankRankFacts";
import { downrankSuggestions, downrankSuggestionSpeech } from "@mygamingassistant/api-client/wow/lib/downrank/downrankSuggestions";
import { mergeDownrankFiles } from "@mygamingassistant/api-client/wow/lib/downrank/loadDownrank";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import type { DownrankFile } from "@mygamingassistant/api-client/wow/types/downrank/downrankFile";
import type { DownrankRank } from "@mygamingassistant/api-client/wow/types/downrank/downrankRank";
import type { DownrankSettings } from "@mygamingassistant/api-client/wow/types/downrank/downrankSettings";

const FILE = spellsJson as DownrankFile;
const FAMILIES = FILE.families;

function family(id: string): DownrankFamily {
  const found = FAMILIES.find((f) => f.id === id);
  if (!found) throw new Error(`no family ${id}`);
  return found;
}

function rank(id: string, number: number): DownrankRank {
  const found = family(id).ranks.find((r) => r.rank === number);
  if (!found) throw new Error(`no ${id} Rank ${number}`);
  return found;
}

function settings(patch: Partial<DownrankSettings> = {}): DownrankSettings {
  return { familyId: "priest-heal", level: 60, bonus: 0, talentPct: 0, manaPct: 0, lowLevelPenalty: true, ...patch };
}

describe("downrank math — Classic's rules on Forever's numbers", () => {
  it("Heal Rank 1 at 60 keeps 0.857 × 0.85 × 26/60 of your bonus", () => {
    const row = downrankRow(rank("priest-heal", 1), settings({ bonus: 1000 }));
    expect(row.effectiveCoefficient).toBeCloseTo(0.3157, 4);
    expect(row.bonusAdded).toBeCloseTo(315.7, 1);
    // 270 + 2 a level for the 5 levels to its max level 21, then no more.
    expect(row.baseAvg).toBe(280);
    expect(row.amount).toBeCloseTo(595.7, 1);
    expect(row.perMana).toBeCloseTo(row.amount / 155, 6);
  });

  it("matches the Forever tooltip's roll at the learn level", () => {
    const row = downrankRow(rank("priest-heal", 1), settings({ level: 16 }));
    expect([row.baseMin, row.baseMax]).toEqual([250, 290]);
    expect(row.penaltyFactor).toBeCloseTo(0.85);
  });

  it("switches the below-level-20 penalty off", () => {
    const row = downrankRow(rank("priest-heal", 1), settings({ bonus: 1000, lowLevelPenalty: false }));
    expect(row.effectiveCoefficient).toBeCloseTo((0.857 * 26) / 60, 4);
  });

  it("starts the downranking penalty past max level + 5", () => {
    const heal1 = rank("priest-heal", 1);
    expect(heal1.fullBonusUntil).toBe(26);
    expect(downrankFactor(heal1, 26)).toBe(1);
    expect(downrankFactor(heal1, 27)).toBeCloseTo(26 / 27);
    expect(levelsGained(heal1, 18)).toBe(2);
    expect(levelsGained(heal1, 60)).toBe(5);
  });

  it("counts every tick of a heal over time", () => {
    const renew = rank("priest-renew", 1);
    const row = downrankRow(renew, settings({ familyId: "priest-renew", level: renew.level, bonus: 100, lowLevelPenalty: false }));
    expect(renew.periodic).not.toBeNull();
    const ticks = renew.periodic?.ticks ?? 0;
    expect(row.baseAvg).toBe((renew.periodic?.tick ?? 0) * ticks);
    expect(row.effectiveCoefficient).toBeCloseTo((renew.periodic?.coefficient ?? 0) * ticks);
  });

  it("divides by the cast (never under the global cooldown), or by a tick-only spell's duration", () => {
    expect(spellSeconds(rank("priest-heal", 1))).toBe(3);
    expect(spellSeconds(rank("priest-flash-heal", 1))).toBe(1.5);
    expect(spellSeconds(rank("priest-renew", 1))).toBe(15);
    // Regrowth lands at once too, so its cast counts, not its heal over time.
    expect(spellSeconds(rank("druid-regrowth", 1))).toBe(2);
  });

  it("applies talents to the whole amount and to the mana", () => {
    const plain = downrankRow(rank("priest-heal", 4), settings({ bonus: 200 }));
    const talented = downrankRow(rank("priest-heal", 4), settings({ bonus: 200, talentPct: 10, manaPct: 15 }));
    expect(talented.amount).toBeCloseTo(plain.amount * 1.1);
    expect(talented.mana).toBeCloseTo(plain.mana * 0.85);
  });
});

describe("downrank highlights", () => {
  it("moves Greater Heal's best rank per mana down as +healing rises", () => {
    const greater = family("priest-greater-heal");
    expect(bestRanks(downrankRows(greater.ranks, settings({ bonus: 0 })))).toEqual({ perMana: 5, perSecond: 5 });
    expect(bestRanks(downrankRows(greater.ranks, settings({ bonus: 600 })))).toEqual({ perMana: 3, perSecond: 5 });
  });

  it("only picks ranks you can have at your level", () => {
    const heal = family("priest-heal");
    expect(bestRanks(downrankRows(heal.ranks, settings({ level: 20 })))).toEqual({ perMana: 1, perSecond: 1 });
    const greater = family("priest-greater-heal");
    const early = downrankRows(greater.ranks, settings({ level: greater.ranks[0].level - 1 }));
    expect(early.every((r) => !r.learnable)).toBe(true);
    expect(bestRanks(early)).toEqual({ perMana: null, perSecond: null });
  });

  it("writes the macro line that casts a rank", () => {
    expect(macroLine("Heal", 2)).toBe("/cast Heal(Rank 2)");
  });
});

describe("downrank data", () => {
  it("fills Classic ranks in rank order", () => {
    const heal = family("priest-heal");
    const [first, ...rest] = heal.ranks;
    const merged = mergeDownrankFiles(
      { ...FILE, families: [{ ...heal, ranks: rest }] },
      { source: "", families: [{ id: heal.id, ranks: [{ ...first, from: "classic" }] }] },
    );
    expect(merged[0].ranks.map((r) => r.rank)).toEqual(heal.ranks.map((r) => r.rank));
    expect(merged[0].ranks[0].from).toBe("classic");
  });
});

describe("a class page's downrank link", () => {
  it("opens the calculator on that class, not the saved one", () => {
    const mage = findClass("mage");
    if (!mage) throw new Error("no mage");
    const link = classToolLinks(mage).find((l) => l.href.startsWith(DOWNRANK_PATH));
    const params = new URL(link?.href ?? "", "https://example.test").searchParams;
    const parsed = parseDownrankSettings(params, FAMILIES, { classId: "warlock", level: null, bonus: {} });
    expect(family(parsed.familyId).classId).toBe("mage");
  });
});

describe("downrank URL", () => {
  const fallback = { classId: null, level: null, bonus: {} };

  it("round-trips every setting", () => {
    const wanted = settings({ familyId: "mage-frostbolt", level: 42, bonus: 350, talentPct: 10, manaPct: 5, lowLevelPenalty: false });
    const params = writeDownrankSettings(new URLSearchParams("keep=1"), wanted);
    expect(params.toString()).toBe("keep=1&spell=mage-frostbolt&lvl=42&bonus=350&tal=10&mana=5&p20=0");
    expect(parseDownrankSettings(params, FAMILIES, fallback)).toEqual(wanted);
  });

  it("leaves zero talents and the default penalty out, but names a 0 bonus", () => {
    const params = writeDownrankSettings(new URLSearchParams("bonus=5&tal=3&p20=0"), settings());
    expect(params.toString()).toBe("bonus=0&spell=priest-heal&lvl=60");
  });

  it("falls back to the saved class and level, else the priest and the level cap", () => {
    const empty = new URLSearchParams();
    const saved = parseDownrankSettings(empty, FAMILIES, { ...fallback, classId: "shaman", level: 33 });
    expect([saved.familyId, saved.level]).toEqual(["shaman-healing-wave", 33]);
    const warrior = parseDownrankSettings(empty, FAMILIES, { ...fallback, classId: "warrior" });
    expect([warrior.familyId, warrior.level]).toEqual(["priest-lesser-heal", levelCap()]);
    expect(defaultFamilyId(FAMILIES, null)).toBe("priest-lesser-heal");
  });

  it("ignores an unknown spell and clamps bad numbers", () => {
    const parsed = parseDownrankSettings(new URLSearchParams("spell=nope&lvl=abc&bonus=-5&tal=500&mana=x"), FAMILIES, fallback);
    expect(parsed).toEqual(settings({ familyId: "priest-lesser-heal", level: levelCap(), bonus: 0, talentPct: 100, manaPct: 0 }));
  });
});

describe("downrank ?class=", () => {
  const warlock = { classId: "warlock" as const, level: null, bonus: {} };
  const parse = (query: string) => parseDownrankSettings(new URLSearchParams(query), FAMILIES, warlock);

  it("opens the class's first family; a valid spell wins over it", () => {
    expect(parse("class=mage").familyId).toBe(defaultFamilyId(FAMILIES, "mage"));
    expect(parse("class=mage&spell=priest-heal").familyId).toBe("priest-heal");
    expect(parse("class=mage&spell=nope").familyId).toBe(defaultFamilyId(FAMILIES, "mage"));
  });

  it("falls back to the saved class for an unknown class or one with no spells here", () => {
    const saved = defaultFamilyId(FAMILIES, "warlock");
    expect(parse("class=nope").familyId).toBe(saved);
    expect(parse("class=warrior").familyId).toBe(saved);
  });

  it("is dropped once the settings are written", () => {
    expect(writeDownrankSettings(new URLSearchParams("class=mage&keep=1"), settings()).toString()).toBe("keep=1&spell=priest-heal&lvl=60&bonus=0");
  });

  it("every class page that links to the calculator opens it on its own class", () => {
    for (const wowClass of WOW_CLASSES) {
      const link = classToolLinks(wowClass).find((l) => l.href.startsWith(DOWNRANK_PATH));
      if (!link) continue;
      expect(family(parse(link.href.split("?")[1]).familyId).classId).toBe(wowClass.id);
    }
  });
});

describe("downrank suggestions", () => {
  it("suggests one rank when it wins both ways, two when they differ, none before any is learnable", () => {
    expect(downrankSuggestions({ perMana: 5, perSecond: 5 }, "healing")).toEqual([
      { key: "both", label: "Most healing per mana and per second", rank: 5 },
    ]);
    expect(downrankSuggestions({ perMana: 3, perSecond: 5 }, "damage")).toEqual([
      { key: "mana", label: "Most damage per mana — when mana is tight", rank: 3 },
      { key: "speed", label: "Most damage per second — when you need it fast", rank: 5 },
    ]);
    expect(downrankSuggestions({ perMana: null, perSecond: null }, "healing")).toEqual([]);
  });
});

describe("what a rank's card says", () => {
  it("says when it's learned, or when it will be, and how long it keeps the full bonus", () => {
    const first = rank("priest-heal", 1);
    expect(downrankRankLevelLine(downrankRow(first, settings({ level: 60 })))).toBe(`Learned at ${first.level} · full bonus to ${first.fullBonusUntil}`);
    expect(downrankRankLevelLine(downrankRow(first, settings({ level: 1 })))).toBe(`Learn at ${first.level} · full bonus to ${first.fullBonusUntil}`);
  });

  it("puts what decides between ranks first", () => {
    const figures = downrankRankFigures(downrankRow(rank("priest-heal", 1), settings()), "healing");
    expect(figures.headline.map((f) => f.term)).toEqual(["Total healing", "Mana", "Per mana", "Per second"]);
    expect(figures.detail.map((f) => f.term)).toEqual(["Base healing", "Cast", "From your bonus"]);
  });

  it("knows the highlighted ranks", () => {
    expect([1, 2, 3].map((n) => isBestRank({ perMana: 1, perSecond: 3 }, n))).toEqual([true, false, true]);
  });
});

describe("the calculator's choices and words", () => {
  it("offers only classes with a spell, each with its own", () => {
    expect(downrankClasses(FAMILIES).map((c) => c.id)).not.toContain("warrior");
    expect(familiesOfClass(FAMILIES, "mage").map((f) => f.id)).toEqual(["mage-frostbolt", "mage-fireball"]);
  });

  it("tags the below-level-20 rule as Classic and unconfirmed", () => {
    expect(downrankFormulaPoints("heal").map((point) => point.tags.map((tag) => tag.provenance))).toEqual([["client"], ["classic", "unconfirmed"], ["classic"], []]);
  });

  it("says the suggestions in one sentence, or when the spell is learned", () => {
    expect(downrankSuggestionSpeech("Heal", downrankSuggestions({ perMana: 1, perSecond: 3 }, "healing"), 16)).toBe(
      "Heal. Most healing per mana — when mana is tight: Rank 1. Most healing per second — when you need it fast: Rank 3",
    );
    expect(downrankSuggestionSpeech("Heal", [], 16)).toBe("You learn Heal at level 16.");
  });
});

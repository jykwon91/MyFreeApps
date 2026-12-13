import { describe, expect, it } from "vitest";
import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { RAID_DUTIES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidDuties";
import prepJson from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrep.json";
import sourcesJson from "@mygamingassistant/api-client/wow/data/raidPrep/classic/sources.json";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import { FOREVER_SPELLBOOK_FILES } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookFiles";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { consumablesFor } from "@mygamingassistant/api-client/wow/lib/raidPrep/consumablesFor";
import { nextStage, stageProgress } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import { raidPrepStages } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepStages";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";

const prep = prepJson as unknown as RaidPrepData;
const [barrow, , onyxia] = RAID_PREP_RAIDS;

function stages(over: Partial<Parameters<typeof raidPrepStages>[0]> = {}) {
  return raidPrepStages({
    raid: onyxia,
    classId: "warlock",
    level: 60,
    steps: prep.attunement.A,
    hasKey: false,
    plan: null,
    supplies: consumablesFor(prep, "onyxia", "warlock", "affliction"),
    ticked: new Set(),
    owned: new Set(),
    ...over,
  });
}

describe("raid list", () => {
  it("has one open raid per size, smallest first", () => {
    expect(RAID_PREP_RAIDS.map((r) => [r.size, r.name])).toEqual([
      [10, "Barrow Deeps"],
      [20, "Hyjal Summit"],
      [40, "Onyxia's Lair"],
    ]);
    expect(prep.hyjalBosses).toHaveLength(RAID_PREP_RAIDS[1].bosses);
  });

  it("never lists an open raid among the ones only in the game files", () => {
    for (const raid of RAID_PREP_RAIDS) expect(prep.otherRaidMaps).not.toContain(raid.name);
    expect(prep.otherRaidMaps).toContain("Molten Core");
  });
});

describe("consumables", () => {
  it("gives a warlock Soul Shards, and fire protection only for Onyxia", () => {
    const ids = (raid: "barrow_deeps" | "onyxia") => consumablesFor(prep, raid, "warlock", "affliction").map(([id]) => id);
    expect(ids("onyxia")).toContain(6265);
    expect(ids("onyxia")).toContain(13457);
    expect(ids("barrow_deeps")).not.toContain(13457);
  });

  it("has a named list for every class and spec of every raid", () => {
    for (const raid of RAID_PREP_RAIDS) {
      for (const cls of WOW_CLASSES) {
        for (const spec of cls.specs) {
          const rows = consumablesFor(prep, raid.key, cls.id, spec.id);
          expect(rows.length, `${raid.key} ${cls.id} ${spec.id}`).toBeGreaterThan(0);
          for (const [id] of rows) expect(prep.items[String(id)]?.name).toBeTruthy();
        }
      }
    }
  });

  it("says where the uncrafted ones come from, except the ones listed here", () => {
    const sources = createSourceLookup(sourcesJson as unknown as RawSourcesFile);
    // Made by a class, or with no vendor, quest or drop in the Classic data: the page says it doesn't know.
    const without = [6265, 8928, 9421, 11952, 20520, 20844, 21151];
    for (const [id, item] of Object.entries(prep.items)) {
      if (item.craft || item.food) continue;
      expect(hasSources(sources.reagent(Number(id))), item.name).toBe(!without.includes(Number(id)));
    }
  });
});

describe("Onyxia attunement", () => {
  it("is in Blizzard's API except the one step only its article names", () => {
    expect(prep.attunement.A[prep.attunement.A.length - 1].title).toBe("Drakefire Amulet");
    expect([...prep.attunement.A, ...prep.attunement.H].filter((s) => !s.inApi).map((s) => s.title)).toEqual(["Blood and Thunder"]);
  });
});

describe("class duties", () => {
  it("names only spells in that class's Forever spellbook", async () => {
    for (const [classId, duties] of Object.entries(RAID_DUTIES) as [WowClassId, (typeof RAID_DUTIES)[WowClassId]][]) {
      const book = await FOREVER_SPELLBOOK_FILES[`./${classId}.json`]();
      const names = new Set(book.spells.map((s) => s.name));
      expect(duties.flatMap((d) => d.spells).filter((spell) => !names.has(spell)), classId).toEqual([]);
    }
  });
});

describe("stages", () => {
  it("start with getting in and end with what expires", () => {
    expect(stages().map((s) => s.id)).toEqual(["entry", "gear", "resistance", "enchants", "reputation", "duties", "group", "supplies"]);
  });

  it("point at the attunement until the amulet is in hand", () => {
    const before = stages();
    expect(nextStage(before)?.id).toBe("entry");
    expect(stageProgress(before[0])).toBe(`1 / ${prep.attunement.A.length + 1} done`);
    expect(nextStage(stages({ hasKey: true }))?.id).toBe("duties");
  });

  it("need only the level for a raid with no attunement", () => {
    expect(stageProgress(stages({ raid: barrow, steps: [] })[0])).toBe("1 / 1 done");
    expect(stageProgress(stages({ raid: barrow, steps: [], level: 48 })[0])).toBe("0 / 1 done");
  });
});

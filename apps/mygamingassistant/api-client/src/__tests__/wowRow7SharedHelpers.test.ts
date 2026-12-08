/** The pure rules the website and the phone app share for Quests, Dungeons, Rares and the Library. */
import { describe, expect, it } from "vitest";
import { CHECKLIST_COPY } from "../wow/data/checklists/checklistCopy";
import { checkedCount } from "../wow/lib/checklists/checkedCount";
import { dungeonQuestFaction } from "../wow/lib/dungeons/dungeonQuestFaction";
import { questStepState } from "../wow/lib/dungeons/questStepState";
import { filterQuests } from "../wow/lib/quests/filterQuests";
import { DEFAULT_QUEST_FILTER, parseQuestFilter, writeQuestFilter } from "../wow/lib/quests/questFilterParams";
import { parseQuestId } from "../wow/lib/quests/parseQuestId";
import { questActiveFilterCount } from "../wow/lib/quests/questActiveFilterCount";
import { questFilterChips } from "../wow/lib/quests/questFilterChips";
import { questRowMeta } from "../wow/lib/quests/questRowMeta";
import { filterRares } from "../wow/lib/rares/filterRares";
import { DEFAULT_RARE_FILTERS } from "../wow/lib/rares/rareFilterParams";
import { rareFilterChips } from "../wow/lib/rares/rareFilterChips";
import type { QuestFilter } from "../wow/types/quests/questFilter";
import type { QuestIndexEntry } from "../wow/types/quests/questIndexEntry";
import type { Rare } from "../wow/types/rares/rare";
import type { RareFilters } from "../wow/types/rares/rareFilters";

function quest(id: number, level: number, overrides: Partial<QuestIndexEntry> = {}): QuestIndexEntry {
  return { id, name: `Quest ${id}`, level, minLevel: level, side: "A", zoneId: 40, isNew: false, searchWords: [`quest${id}`], ...overrides };
}

function rare(id: number, minLevel: number | null, maxLevel: number | null): Rare {
  return { id, name: `Rare ${id}`, classification: "rare", classic: minLevel !== null, seenOn: null, minLevel, maxLevel, spawns: [], drops: [] };
}

const questFilter = (patch: Partial<QuestFilter>): QuestFilter => ({ ...DEFAULT_QUEST_FILTER, ...patch });
const rareFilters = (patch: Partial<RareFilters>): RareFilters => ({ ...DEFAULT_RARE_FILTERS, ...patch });

describe("a level range typed backwards", () => {
  const quests = [quest(1, 10), quest(2, 25), quest(3, 40)];
  const rares = [rare(1, 10, 12), rare(2, 24, 26), rare(3, 40, 42)];

  it("reads the quest range low to high", () => {
    const shown = filterQuests(quests, questFilter({ minLevel: 30, maxLevel: 20 }), new Set());
    expect(shown.map((q) => q.id)).toEqual([2]);
  });

  it("reads the rare range low to high", () => {
    const shown = filterRares(rares, rareFilters({ minLevel: 30, maxLevel: 20 }), null);
    expect(shown.map((r) => r.id)).toEqual([2]);
  });

  it("leaves a forwards range alone", () => {
    expect(filterQuests(quests, questFilter({ minLevel: 20, maxLevel: 30 }), new Set()).map((q) => q.id)).toEqual([2]);
    expect(filterRares(rares, rareFilters({ minLevel: 20, maxLevel: 30 }), null).map((r) => r.id)).toEqual([2]);
  });
});

describe("the quest side in a link", () => {
  it("accepts Alliance, Horde and Neutral", () => {
    for (const side of ["A", "H", "N"]) expect(parseQuestFilter(new URLSearchParams({ side })).side).toBe(side);
  });

  it("reads anything else as no filter", () => {
    for (const side of ["X", "a", "", "Alliance"]) expect(parseQuestFilter(new URLSearchParams({ side })).side).toBeNull();
  });

  it("writes onto the params it is given and keeps the rest", () => {
    const written = writeQuestFilter(questFilter({ side: "H" }), new URLSearchParams("tab=1&side=A&zone=5&new=1"));
    expect(written.get("tab")).toBe("1");
    expect(written.get("side")).toBe("H");
    expect(written.has("zone")).toBe(false);
    expect(written.has("new")).toBe(false);
  });
});

describe("questStepState", () => {
  it("says where a tick comes from, Battle.net first", () => {
    expect(questStepState(1, new Set([1]), new Set([1]))).toBe("battleNet");
    expect(questStepState(1, new Set([1]), new Set())).toBe("manual");
    expect(questStepState(1, new Set(), new Set([1]))).toBe("battleNet");
    expect(questStepState(1, new Set(), new Set())).toBe("open");
  });
});

describe("rareFilterChips", () => {
  it("lists nothing for no filters", () => {
    expect(rareFilterChips(DEFAULT_RARE_FILTERS, null)).toEqual([]);
  });

  it("lists Fits my level only when a level is set", () => {
    expect(rareFilterChips(rareFilters({ fitsMyLevel: true }), null)).toEqual([]);
    expect(rareFilterChips(rareFilters({ fitsMyLevel: true }), 30).map((c) => c.key)).toEqual(["fitsMyLevel"]);
  });

  it("lists the level range and the confirmed filter in words", () => {
    const chips = rareFilterChips(rareFilters({ minLevel: 10, maxLevel: 20, confirmedOnly: true }), null);
    expect(chips.map((c) => c.label)).toEqual(["Level 10 to 20", "Confirmed in Forever"]);
    expect(rareFilterChips(rareFilters({ minLevel: 10 }), null)[0].label).toBe("Level 10 and up");
    expect(rareFilterChips(rareFilters({ maxLevel: 20 }), null)[0].label).toBe("Level up to 20");
  });

  it("reads a backwards level range low to high, as the list does", () => {
    expect(rareFilterChips(rareFilters({ minLevel: 30, maxLevel: 20 }), null)[0].label).toBe("Level 20 to 30");
  });
});

describe("questRowMeta", () => {
  it("joins level, faction and zone", () => {
    expect(questRowMeta(quest(1, 12, { minLevel: 9 }), "Elwynn Forest")).toBe("Level 12 · from level 9 · Alliance · Elwynn Forest");
  });

  it("leaves out Neutral and a missing zone", () => {
    expect(questRowMeta(quest(1, 12, { side: "N" }), null)).toBe("Level 12");
  });
});

describe("checkedCount", () => {
  it("counts only the ids it is asked about, so entries the data no longer has are ignored", () => {
    expect(checkedCount(["1", "2", "3"], new Set(["2", "3", "999"]))).toBe(2);
    expect(checkedCount([], new Set(["1"]))).toBe(0);
  });
});

describe("dungeonQuestFaction", () => {
  it("uses ?faction= for this visit", () => {
    expect(dungeonQuestFaction(new URLSearchParams("faction=H"), "A")).toBe("H");
  });

  it("falls back to the saved faction", () => {
    expect(dungeonQuestFaction(new URLSearchParams(""), "A")).toBe("A");
    expect(dungeonQuestFaction(new URLSearchParams("faction=N"), "H")).toBe("H");
    expect(dungeonQuestFaction(new URLSearchParams("faction=nope"), "H")).toBe("H");
  });
});

describe("CHECKLIST_COPY", () => {
  it("says one tick, not 1 ticks", () => {
    expect(CHECKLIST_COPY.cleared(1)).toBe("Cleared 1 tick");
    expect(CHECKLIST_COPY.cleared(3)).toBe("Cleared 3 ticks");
    expect(CHECKLIST_COPY.reset(1)).toBe("Reset 1 tick");
    expect(CHECKLIST_COPY.reset(0)).toBe("Reset 0 ticks");
  });
});

describe("questFilterChips", () => {
  it("lists nothing for no filters", () => {
    expect(questFilterChips(DEFAULT_QUEST_FILTER)).toEqual([]);
  });

  it("names each filter in the Filters sheet in words, and leaves out the zone and the search words", () => {
    const chips = questFilterChips(questFilter({ q: "wolf", zoneId: 12, side: "H", minLevel: 10, maxLevel: 20, isNew: true, seenInGame: true }));
    expect(chips.map((c) => c.label)).toEqual(["Horde", "Level 10 to 20", "New in Forever", "Seen in game"]);
  });

  it("reads a backwards level range low to high, as the list does", () => {
    expect(questFilterChips(questFilter({ minLevel: 30, maxLevel: 20 }))[0].label).toBe("Level 20 to 30");
  });

  it("says what turns each one off", () => {
    const filter = questFilter({ side: "A", minLevel: 10, isNew: true });
    expect(questFilterChips(filter).map((c) => c.clears)).toEqual([{ side: null }, { minLevel: null, maxLevel: null }, { isNew: false }]);
  });

  it("has as many chips as the Filters button counts, with the zone counted by the button on the website", () => {
    const filter = questFilter({ zoneId: 3, side: "N", maxLevel: 5, seenInGame: true });
    expect(questFilterChips(filter)).toHaveLength(3);
  });
});

describe("parseQuestId", () => {
  it("takes a whole number above zero", () => {
    expect(parseQuestId("1234")).toBe(1234);
  });

  it("reads leading zeros as the number", () => {
    expect(parseQuestId("007")).toBe(7);
  });

  it("reads anything else as no quest", () => {
    for (const raw of [undefined, "", "0", "00", "-5", "1.5", "abc", "12x", "1e3", "0x10", " 12", "12 ", "+12", "9007199254740993"]) expect(parseQuestId(raw)).toBeNull();
  });
});

describe("questActiveFilterCount", () => {
  it("counts the zone and each filter, and a level range once", () => {
    expect(questActiveFilterCount(DEFAULT_QUEST_FILTER)).toBe(0);
    expect(questActiveFilterCount({ ...DEFAULT_QUEST_FILTER, zoneId: 12, minLevel: 10, maxLevel: 20 })).toBe(2);
    expect(questActiveFilterCount({ ...DEFAULT_QUEST_FILTER, zoneId: 12, minLevel: 10, maxLevel: 20, side: "A", isNew: true, seenInGame: true })).toBe(5);
  });
});

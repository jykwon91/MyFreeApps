/**
 * Which side an advisor quest is for, from the committed data: a one-sided quest is offered to that side
 * only, and a quest no data gives a side says so wherever it's listed.
 */
import { describe, expect, it } from "vitest";
import gearFile from "../wow/data/gear/gearFacts.json";
import sourcesFile from "../wow/data/gear/classic/gearSources.json";
import rewardsFile from "../wow/data/advisor/questRewards.json";
import itemsFile from "../wow/data/items/items.json";
import { decodeGearData } from "../wow/gear/decodeGearData";
import { scorer } from "../wow/gear/rankGear";
import { decodeClientItems } from "../wow/lib/decodeClientItems";
import { loadQuestLeads } from "../wow/lib/advisor/loadQuestLeads";
import { questFlags } from "../wow/lib/advisor/questFlags";
import { loadQuestDetail } from "../wow/lib/quests/loadQuestDetail";
import type { AdvisorInput } from "../wow/types/advisor/advisorInput";
import type { ApiQuest } from "../wow/types/advisor/apiQuest";
import type { GearUpgrade } from "../wow/types/advisor/gearUpgrade";
import type { GearFactsFile } from "../wow/types/gearFactsFile";
import type { GearSourcesFile } from "../wow/types/gearSourcesFile";
import type { PlayerFaction } from "../wow/types/worldMap";
import { advisorInput } from "./support/advisorFixtures";

const list = decodeClientItems(itemsFile, []);
const gear = decodeGearData(gearFile as unknown as GearFactsFile, sourcesFile as unknown as GearSourcesFile);
const apiQuests = rewardsFile.quests as unknown as ApiQuest[];
const GUARD_CAPTAIN_QUEST = 7862;
const GUARD_CAPTAIN_JEWEL = 270225;

/** A naked level 60 warlock of one side, and the advisor's quest cards for one reward. */
async function questCards(itemId: number, faction: PlayerFaction) {
  const item = list.byId.get(itemId)!;
  const score = scorer({ classId: "warlock", specId: "affliction" }, false);
  const base = advisorInput({ worn: [] });
  const questLeads = await loadQuestLeads([{ item } as GearUpgrade], { faction, classId: "warlock", level: 60 }, apiQuests);
  const input: AdvisorInput = {
    ...base,
    settings: { ...base.settings, faction, specId: "affliction" },
    items: list.byId,
    itemList: list.items,
    gear,
    score: (candidate) => score(candidate, list.clientBuild),
    questLeads,
    quests: [],
    completed: new Set(),
  };
  return questFlags(input).flags;
}

describe("a quest Blizzard names no faction for, with Horde NPCs in Classic", () => {
  it("is offered to Horde only", async () => {
    const ids = async (faction: PlayerFaction) => (await questCards(GUARD_CAPTAIN_JEWEL, faction)).map((f) => f.id);
    expect(await ids("H")).toContain(`quest:${GUARD_CAPTAIN_QUEST}`);
    expect(await ids("A")).not.toContain(`quest:${GUARD_CAPTAIN_QUEST}`);
  });
});

describe("a quest no data gives a side", () => {
  /** Raid quests with no faction from Blizzard and no Classic record, so nothing says whose they are. */
  async function unsided(): Promise<ApiQuest[]> {
    const raid = apiQuests.filter((q) => q.faction === null && q.type === "Raid");
    const details = await Promise.all(raid.map((q) => loadQuestDetail(q.id)));
    return raid.filter((_, index) => !details[index].quest);
  }

  it("says so on the raid summary's line", async () => {
    for (const quest of await unsided()) {
      for (const id of [...quest.items, ...quest.choices]) {
        if (!list.byId.has(id)) continue;
        const flags = await questCards(id, "A");
        const line = flags.find((f) => f.id === "quests:raid")?.more?.lines.find((l) => l.refs?.some((r) => r.kind === "quest" && r.id === quest.id));
        if (line) return expect(line.text).toContain("faction not known");
      }
    }
    expect.unreachable("no unsided raid quest reaches the summary");
  });
});

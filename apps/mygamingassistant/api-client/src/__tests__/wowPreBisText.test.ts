import { describe, expect, it } from "vitest";
import { PRE_BIS_COPY } from "../wow/data/preBis/preBisCopy";
import { WOW_CLASSES } from "../wow/data/classes";
import { enchanterLine } from "../wow/lib/preBis/preBisEnchantText";
import { preBisSlotCount } from "../wow/lib/preBis/preBisSlotCount";
import { spotMapHref, spotPlainMapHref, spotText } from "../wow/lib/preBis/preBisSpotText";
import { bossWayText, containerWayText, craftedLeadText, dropWayText, questStepLevelText, questStepTask, questWayText, reputationWayText, vendorWayText } from "../wow/lib/preBis/preBisWayText";
import type { CraftedBy } from "../wow/types/itemPages/craftedBy";
import type { InstanceInfo } from "../wow/types/itemPages/instanceInfo";
import type { PreBisQuestStep } from "../wow/types/preBis/preBisQuestStep";
import type { PreBisWay } from "../wow/types/preBis/preBisWay";

const instance: InstanceInfo = { id: 329, name: "Stratholme", kind: "dungeon", maxLevel: 60, requiredLevel: 45, entrance: null };
const way = <K extends PreBisWay["kind"]>(value: Extract<PreBisWay, { kind: K }>) => value;
const step = (patch: Partial<PreBisQuestStep>): PreBisQuestStep =>
  ({ questId: 1, title: "A Quest", proof: { provenance: "classic" }, minLevel: 20, giver: null, objectives: [], turnIn: null, instanceId: null, ...patch }) as PreBisQuestStep;

describe("a place", () => {
  const spot = { zoneId: 1429, zoneName: "Elwynn Forest", subzone: "Goldshire", x: 42.1, y: 65.9 };

  it("reads as subzone, zone and coordinates, leaving out an empty subzone", () => {
    expect(spotText(spot)).toBe("Goldshire, Elwynn Forest (42.1, 65.9)");
    expect(spotText({ ...spot, subzone: "" })).toBe("Elwynn Forest (42.1, 65.9)");
  });

  it("links to directions there on the World Map", () => {
    expect(spotMapHref(spot)).toBe(`/wow-forever/map?to=${encodeURIComponent("pt:1429,42.1,65.9")}&dir=1`);
    expect(spotPlainMapHref(spot)).toBe(`/wow-forever/map?to=${encodeURIComponent("pt:1429,42.1,65.9")}`);
  });
});

describe("the sentence for each way to get an item", () => {
  it("says who drops it, where and how often, rare chances as under 0.1%", () => {
    expect(bossWayText(way<"boss">({ kind: "boss", mob: "Baron", chance: 12, instance, raid: false }))).toBe("Drops from Baron in Stratholme, 12% per kill.");
    expect(bossWayText(way<"boss">({ kind: "boss", mob: "Baron", chance: 0, instance, raid: true }))).toBe("Raid drop: Baron in Stratholme, under 0.1% per kill.");
  });

  it("names a quest reward and its chain only when the chain has more than one quest", () => {
    const quest = way<"quest">({ kind: "quest", questId: 1, title: "Gift", level: 20, minLevel: 18, hasPage: true, reward: { provenance: "client" }, raid: false });
    expect(questWayText(quest, undefined)).toBe("Quest reward: Gift (level 18 to pick up)");
    expect(questWayText(quest, 1)).toBe("Quest reward: Gift (level 18 to pick up)");
    expect(questWayText({ ...quest, raid: true }, 3)).toBe("Quest reward (needs a raid): Gift (level 18 to pick up), 3 quests in the chain");
  });

  it("names the vendor, the standing with its price, the open-world drop and the container", () => {
    expect(vendorWayText(way<"vendor">({ kind: "vendor", vendor: "Gnomer", spot: { zoneId: 1, zoneName: "Z", subzone: "", x: 1, y: 2 } }))).toBe("Sold by Gnomer.");
    const reputation = way<"reputation">({ kind: "reputation", faction: "Darnassus", rank: "Honored", price: 25_000, vendors: [] });
    expect(reputationWayText(reputation)).toBe("Reputation: Honored with Darnassus, ~2g 50s.");
    expect(reputationWayText({ ...reputation, price: null })).toBe("Reputation: Honored with Darnassus.");
    const drop = way<"drop">({ kind: "drop", mob: "Wolf", chance: 3, levels: [30, 35], spot: null, zones: ["Hillsbrad"], raid: false });
    expect(dropWayText(drop)).toBe("Open-world drop, levels 30-35: best from Wolf (3% per kill).");
    expect(dropWayText({ ...drop, mob: null, chance: null })).toBe("Open-world drop, levels 30-35: Hillsbrad.");
    expect(dropWayText({ ...drop, mob: null, chance: null, zones: [], raid: true })).toBe("World boss drop (needs a raid), levels 30-35.");
    expect(containerWayText(way<"container">({ kind: "container", names: ["A Chest", "A Box"] }))).toBe("Found in A Chest, A Box.");
  });

  it("says how a crafted item is learned", () => {
    const craft = { profession: "tailoring", skill: 225, learn: "item" } as CraftedBy;
    expect(craftedLeadText(craft)).toBe("Crafted: Tailoring 225, learned from a recipe");
    expect(craftedLeadText({ ...craft, learn: "trainer" })).toBe("Crafted: Tailoring 225, learned from a trainer");
    expect(craftedLeadText({ ...craft, learn: "start" })).toBe("Crafted: Tailoring 225, learned with the profession");
    expect(craftedLeadText({ ...craft, learn: "quest" })).toBe("Crafted: Tailoring 225, learned from a quest");
    expect(craftedLeadText({ ...craft, learn: "" })).toBe("Crafted: Tailoring 225, learned source not known");
  });
});

describe("a quest step", () => {
  it("says what to do: the goals with their counts, or the turn-in alone", () => {
    expect(questStepTask(step({}))).toBe(PRE_BIS_COPY.noGoal);
    const objectives = [
      { kind: "kill", id: 1, name: "Gnoll", count: 8, insideDungeon: false },
      { kind: "item", id: 2, name: "Key", count: 1, insideDungeon: true },
    ] as PreBisQuestStep["objectives"];
    expect(questStepTask(step({ objectives }))).toBe("Gnoll x8, Key (inside the dungeon)");
  });

  it("gives its level and says when it needs a dungeon group", () => {
    expect(questStepLevelText(step({}))).toBe("(level 20)");
    expect(questStepLevelText(step({ instanceId: 329 }))).toBe("(level 20, needs a dungeon group)");
  });
});

describe("an enchant's line", () => {
  it("says whether an enchanter makes it or applies it, at what skill, and when a trainer teaches it", () => {
    expect(enchanterLine(true, 150, { source: "item", skill: 150, itemId: 1, item: "Formula" })).toBe("An enchanter makes it (skill 150).");
    expect(enchanterLine(false, null, { source: "trainer" })).toBe("An enchanter applies it; taught by enchanting trainers.");
  });
});

describe("the progress lines", () => {
  it("counts the slots done and the ones with nothing known", () => {
    expect(PRE_BIS_COPY.slotsDone(3, 16, 0)).toBe("3 / 16 slots done");
    expect(PRE_BIS_COPY.slotsDone(3, 16, 2)).toBe("3 / 16 slots done · 2 with nothing known");
    expect(PRE_BIS_COPY.runSlots(1)).toBe("· 1 slot");
    expect(PRE_BIS_COPY.runSlots(3)).toBe("· 3 slots");
    expect(PRE_BIS_COPY.rewardJoin(true)).toBe("or");
    expect(PRE_BIS_COPY.rewardJoin(false)).toBe("and");
  });

  it("counts the slot cards a class gets, rings and trinkets twice", () => {
    for (const { id } of WOW_CLASSES) expect(preBisSlotCount(id)).toBeGreaterThanOrEqual(17);
  });
});

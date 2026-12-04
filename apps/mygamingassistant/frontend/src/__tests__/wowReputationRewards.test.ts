import { describe, expect, it } from "vitest";
import rewardsJson from "@mygamingassistant/api-client/wow/data/reputation/reputationRewards.json";
import sourcesJson from "@mygamingassistant/api-client/wow/data/reputation/classic/reputationRewardSources.json";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { classItemScore } from "@mygamingassistant/api-client/wow/lib/reputation/classItemScore";
import { buildReputationView } from "@mygamingassistant/api-client/wow/lib/reputation/buildReputationView";
import { decodeReputation } from "@mygamingassistant/api-client/wow/lib/reputation/decodeReputation";
import { parseStoredProfessions } from "@mygamingassistant/api-client/wow/lib/reputation/parseStoredProfessions";
import {
  DEFAULT_REPUTATION_FILTERS,
  parseReputationFilters,
  writeReputationFilters,
} from "@mygamingassistant/api-client/wow/lib/reputation/reputationFilterParams";
import { REWARD_REASON } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { professionOfSkillLine, rewardFit } from "@mygamingassistant/api-client/wow/lib/reputation/rewardFit";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ItemScorer } from "@mygamingassistant/api-client/wow/types/itemCompare/itemScorer";
import type { ReputationData } from "@mygamingassistant/api-client/wow/types/reputation/reputationData";
import type { ReputationDataFiles } from "@mygamingassistant/api-client/wow/types/reputation/reputationDataFiles";
import type { ReputationReward } from "@mygamingassistant/api-client/wow/types/reputation/reputationReward";
import { REWARD_TAG } from "@mygamingassistant/api-client/wow/types/reputation/rewardTag";
import type { RewardViewer } from "@mygamingassistant/api-client/wow/types/reputation/rewardViewer";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { fixtureList } from "./wowClientItemsFixture";

const data = decodeReputation({ rewards: rewardsJson, sources: sourcesJson } as unknown as ReputationDataFiles);
const items = fixtureList();
const WARLOCK: RewardViewer = { classId: "warlock", faction: FACTION.alliance, professions: ["tailoring", "enchanting"] };

function scoreFor(classId: WowClassId): ItemScorer {
  return classItemScore(classId, items.clientBuild, new Map());
}

function reward(overrides: Partial<ReputationReward>): ReputationReward {
  return {
    id: 1,
    name: "Test Reward",
    quality: "rare",
    factionId: 529,
    rank: "Honored",
    rankIndex: 5,
    itemClass: 4,
    inventoryType: 0,
    classes: null,
    side: FACTION.neutral,
    price: null,
    bindOnPickup: true,
    skillLine: null,
    skill: null,
    teaches: null,
    classicOnly: false,
    vendors: [],
    quests: [],
    ...overrides,
  };
}

function item(id: number): ClientItem {
  const found = items.byId.get(id);
  if (!found) throw new Error(`no fixture item ${id}`);
  return found;
}

describe("decodeReputation (the generated files)", () => {
  it("lists every Forever reward and the Classic-only ones, each with a known faction and standing", () => {
    expect(data.rewards.length).toBe(rewardsJson.items.length + sourcesJson.items.length);
    for (const r of data.rewards) {
      expect(data.factions.has(r.factionId)).toBe(true);
      expect(r.rankIndex).toBeGreaterThanOrEqual(0);
    }
    expect(data.rewards.filter((r) => r.classicOnly)).toHaveLength(sourcesJson.items.length);
  });

  it("gives factions their side", () => {
    expect(data.factions.get(509)?.side).toBe(FACTION.alliance);
    expect(data.factions.get(510)?.side).toBe(FACTION.horde);
    expect(data.factions.get(576)?.side).toBe(FACTION.neutral);
  });

  it("names an instance vendor by its instance, with no map spot", () => {
    const thorium = data.rewards.filter((r) => r.factionId === 59).flatMap((r) => r.vendors);
    const lokhtos = thorium.find((v) => v.name === "Lokhtos Darkbargainer");
    expect(lokhtos).toMatchObject({ spot: null, instance: "Blackrock Depths" });
  });

  it("places open-world vendors and kills on a named zone", () => {
    const spotted = data.rewards.flatMap((r) => r.vendors).filter((v) => v.spot !== null);
    expect(spotted.length).toBeGreaterThan(0);
    for (const v of spotted) expect(v.spot?.zoneName).not.toBe("");
    const timbermaw = data.earn.get(576);
    expect(timbermaw?.kills.length).toBeGreaterThan(0);
    for (const k of timbermaw?.kills ?? []) expect(k.spot.zoneName).not.toBe("");
  });

  it("reads a recipe's skill and what it teaches", () => {
    const recipe = data.rewards.find((r) => r.teaches !== null && r.skillLine === 197);
    expect(recipe?.skill).toBeGreaterThan(0);
    expect(recipe?.teaches?.name).not.toBe("");
  });
});

describe("rewardFit", () => {
  const warlockScore = scoreFor("warlock");

  it("tags gear the class can wear and wants as the class", () => {
    expect(rewardFit(reward({ id: 9005 }), WARLOCK, item(9005), warlockScore)).toMatchObject({ tag: REWARD_TAG.class, label: "Warlock" });
  });

  it("doesn't count Stamina alone, which every class wants", () => {
    expect(rewardFit(reward({ id: 9004 }), WARLOCK, item(9004), warlockScore).tag).toBe(REWARD_TAG.other);
  });

  it("doesn't tag plate or a robe for other classes as a warlock's", () => {
    expect(rewardFit(reward({ id: 12640 }), WARLOCK, item(12640), warlockScore).tag).toBe(REWARD_TAG.other);
    const robe = reward({ id: 9007, classes: ["mage", "priest"] });
    expect(rewardFit(robe, WARLOCK, item(9007), warlockScore).tag).toBe(REWARD_TAG.other);
  });

  it("counts an Equip spell's stats", () => {
    expect(rewardFit(reward({ id: 9006 }), WARLOCK, item(9006), warlockScore).tag).toBe(REWARD_TAG.other);
    const withEquip = classItemScore("warlock", items.clientBuild, new Map([[9006, { intellect: 5 }]]));
    expect(rewardFit(reward({ id: 9006 }), WARLOCK, item(9006), withEquip).tag).toBe(REWARD_TAG.class);
  });

  it("says gear missing from the item list has stats we don't know", () => {
    expect(rewardFit(reward({ itemClass: 4 }), WARLOCK, undefined, warlockScore)).toMatchObject({
      tag: REWARD_TAG.other,
      reason: REWARD_REASON.statsUnknown,
    });
  });

  it("follows the picked class", () => {
    const warrior: RewardViewer = { ...WARLOCK, classId: "warrior" };
    expect(rewardFit(reward({ id: 12640 }), warrior, item(12640), scoreFor("warrior"))).toMatchObject({ tag: REWARD_TAG.class, label: "Warrior" });
  });

  it("tags a recipe for a picked profession, and one for another profession as not for you", () => {
    const tailoring = reward({ itemClass: 9, skillLine: 197, skill: 300 });
    expect(rewardFit(tailoring, WARLOCK, undefined, warlockScore)).toMatchObject({ tag: REWARD_TAG.profession, label: "Tailoring" });
    const leather = reward({ itemClass: 9, skillLine: 165, skill: 300 });
    expect(rewardFit(leather, WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.other);
  });

  it("counts the client's First Aid child skill line as First Aid", () => {
    expect(professionOfSkillLine(2942)).toBe("firstaid");
    expect(professionOfSkillLine(333)).toBe("enchanting");
    expect(professionOfSkillLine(1)).toBeNull();
    const bandage = reward({ itemClass: 0, skillLine: 2942, skill: 225 });
    expect(rewardFit(bandage, { ...WARLOCK, professions: ["firstaid"] }, undefined, warlockScore).tag).toBe(REWARD_TAG.profession);
  });

  it("tags bags, consumables and tabards for anyone", () => {
    expect(rewardFit(reward({ itemClass: 1 }), WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.general);
    expect(rewardFit(reward({ itemClass: 0 }), WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.general);
    expect(rewardFit(reward({ itemClass: 4, inventoryType: 19 }), WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.general);
  });

  it("tags a class-only item outside the item list by its class list", () => {
    expect(rewardFit(reward({ classes: ["warlock"] }), WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.class);
    expect(rewardFit(reward({ classes: ["rogue"] }), WARLOCK, undefined, warlockScore).tag).toBe(REWARD_TAG.other);
  });
});

describe("buildReputationView", () => {
  const ARGENT = { id: 529, name: "Argent Dawn", side: FACTION.neutral };
  const LEAGUE = { id: 509, name: "The League of Arathor", side: FACTION.alliance };
  const DEFILERS = { id: 510, name: "The Defilers", side: FACTION.horde };
  const small: ReputationData = {
    rewards: [
      reward({ id: 9005, name: "Twin Ring", factionId: 529, rank: "Revered", rankIndex: 6 }),
      reward({ id: 2, name: "Pattern", factionId: 529, rank: "Friendly", rankIndex: 4, itemClass: 9, skillLine: 197 }),
      reward({ id: 3, name: "Leather Pattern", factionId: 529, rank: "Friendly", rankIndex: 4, itemClass: 9, skillLine: 165 }),
      reward({ id: 4, name: "Bag", factionId: 509, itemClass: 1 }),
      reward({ id: 5, name: "Defiler Bag", factionId: 510, itemClass: 1 }),
      reward({ id: 6, name: "Horde-race Bag", factionId: 529, itemClass: 1, side: FACTION.horde }),
    ],
    factions: new Map([ARGENT, LEAGUE, DEFILERS].map((f) => [f.id, f])),
    earn: new Map(),
    clientBuild: "test",
  };
  const score = scoreFor("warlock");

  it("hides the other side's rewards and counts tags for the rest", () => {
    const view = buildReputationView(small, items, WARLOCK, DEFAULT_REPUTATION_FILTERS, score);
    expect(view.otherSide).toBe(2);
    expect(view.tagCounts).toEqual({ class: 1, profession: 1, general: 1, other: 1 });
    expect(view.factions.map((f) => f.id)).toEqual([529, 509]);
  });

  it("shows what's good for you by default, factions by name, lowest standing first", () => {
    const view = buildReputationView(small, items, WARLOCK, DEFAULT_REPUTATION_FILTERS, score);
    expect(view.shown).toBe(3);
    expect(view.groups.map((g) => g.faction.name)).toEqual(["Argent Dawn", "The League of Arathor"]);
    expect(view.groups[0].rewards.map((r) => r.reward.name)).toEqual(["Pattern", "Twin Ring"]);
  });

  it("filters by tag and by faction", () => {
    const all = buildReputationView(small, items, WARLOCK, { show: "all", factionId: null }, score);
    expect(all.shown).toBe(4);
    const prof = buildReputationView(small, items, WARLOCK, { show: "profession", factionId: null }, score);
    expect(prof.groups.flatMap((g) => g.rewards.map((r) => r.reward.id))).toEqual([2]);
    const league = buildReputationView(small, items, WARLOCK, { show: "all", factionId: 509 }, score);
    expect(league.groups.map((g) => g.faction.id)).toEqual([509]);
  });

  it("ignores a picked faction the viewer's side can't earn", () => {
    const horde = { ...WARLOCK, faction: FACTION.horde };
    const view = buildReputationView(small, items, horde, { show: "all", factionId: 509 }, score);
    expect(view.groups.map((g) => g.faction.id)).toEqual([529, 510]);
  });

  it("shows Horde rewards to a Horde player", () => {
    const view = buildReputationView(small, items, { ...WARLOCK, faction: FACTION.horde }, { show: "all", factionId: null }, score);
    expect(view.groups.map((g) => g.faction.id)).toEqual([529, 510]);
  });
});

describe("reputation filter params", () => {
  it("round-trips through the URL and leaves defaults out", () => {
    const written = writeReputationFilters(new URLSearchParams("x=1"), { show: "class", factionId: 576 });
    expect(written.toString()).toBe("x=1&show=class&faction=576");
    expect(parseReputationFilters(written)).toEqual({ show: "class", factionId: 576 });
    expect(writeReputationFilters(written, DEFAULT_REPUTATION_FILTERS).toString()).toBe("x=1");
  });

  it("reads anything malformed as the default", () => {
    expect(parseReputationFilters(new URLSearchParams("show=bogus&faction=-3"))).toEqual(DEFAULT_REPUTATION_FILTERS);
  });
});

describe("parseStoredProfessions", () => {
  it("keeps known professions in picker order and drops the rest", () => {
    expect(parseStoredProfessions(["tailoring", "cooking", "enchanting"])).toEqual(["enchanting", "tailoring"]);
    expect(parseStoredProfessions("tailoring")).toBeNull();
  });
});

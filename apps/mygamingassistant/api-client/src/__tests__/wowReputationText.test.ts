import { describe, expect, it } from "vitest";
import { REPUTATION_TEXT } from "../wow/data/reputation/reputationConfig";
import { earnInstanceText, earnKillsHeading, earnKillText, earnQuestsHeading, earnQuestText } from "../wow/lib/reputation/earnText";
import { rewardFacts } from "../wow/lib/reputation/rewardFacts";
import type { ReputationReward } from "../wow/types/reputation/reputationReward";

const REWARD = { price: 15000, skill: null, bindOnPickup: false } as ReputationReward;

describe("what a reward asks besides its standing", () => {
  it("is just the price when nothing else is asked", () => {
    expect(rewardFacts(REWARD, { requiredLevel: 0 })).toEqual(["1g 50s"]);
    expect(rewardFacts(REWARD, undefined)).toEqual(["1g 50s"]);
  });

  it("says when the price isn't known", () => {
    expect(rewardFacts({ ...REWARD, price: null }, undefined)).toEqual([REPUTATION_TEXT.priceUnknown]);
  });

  it("adds the level, the skill and binding in that order", () => {
    expect(rewardFacts({ ...REWARD, skill: 300, bindOnPickup: true }, { requiredLevel: 55 })).toEqual(["1g 50s", "Level 55", "Needs skill 300", "Binds when picked up"]);
  });
});

describe("how a standing is earned", () => {
  it("words a quest, a creature and an instance", () => {
    expect(earnQuestText({ id: 1, title: "Underground Assault", level: 20, side: "A", value: 500 })).toBe("Underground Assault · level 20 · +500");
    expect(earnKillText({ npcId: 1, name: "Boar", levelMin: 5, levelMax: 7, value: 10, maxRank: "Neutral", side: "N", spot: { zoneId: 1, zoneName: "Elwynn Forest", x: 1, y: 2 } })).toBe(
      "Boar · level 5–7 · +10 up to Neutral · Elwynn Forest",
    );
    expect(earnInstanceText({ name: "Scarlet Monastery", creatures: 12, value: 10, maxRank: "Honored" })).toBe("Scarlet Monastery · kinds of creature: 12 · up to +10 a kill, up to Honored");
  });

  it("counts what the player's own side can do", () => {
    expect(earnQuestsHeading({ questCount: { A: 15, H: 1 } }, "A")).toBe("Quests (15 in all, most reputation first)");
    expect(earnKillsHeading({ killCount: { A: 0, H: 4 } }, "H")).toBe("Creatures to kill (4 in all, most common first)");
  });
});

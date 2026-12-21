import { PRE_BIS_DOUBLE_SLOTS } from "../../data/preBis/preBisConfig";
import { loadCraftingData } from "../../crafting/loadCraftingData";
import { loadPreBisWorld } from "../../worldMap/loadPreBisWorld";
import { loadItemPage } from "../itemPages/itemPageLoader";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import { loadReputation } from "../reputation/loadReputation";
import { formulaOf } from "./formulaOf";
import { itemWays } from "./itemWays";
import { preBisInstances } from "./preBisInstances";
import { preBisQuestStep } from "./preBisQuestSteps";
import { preBisRewardClashes } from "./preBisRewardClashes";
import { preBisSlots } from "./preBisSlots";
import { questProof } from "./questProof";
import { loadQuestSeen } from "../quests/loadQuestSeen";
import type { CraftingProfession } from "../../types/crafting";
import type { GearRanking } from "../../types/gearRanking";
import type { GearSettings } from "../../types/gearSettings";
import { ITEM_PAGE_RESULT } from "../../types/itemPages/itemPageResultKind";
import type { ForeverQuestSources } from "../../types/preBis/foreverQuestSources";
import type { ForeverQuestsFile } from "../../types/preBis/foreverQuestsFile";
import type { PreBisChoice } from "../../types/preBis/preBisChoice";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisReward } from "../../types/preBis/preBisReward";
import type { PreBisWay } from "../../types/preBis/preBisWay";
import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";

/**
 * The best pre-raid way to get each slot's ranked items, with the quest chains and recipes behind them.
 * The ranking decides what "best" means: the Pre-raid BiS page scores for a spec, Raid preparation for a
 * resistance.
 */
export async function loadPreBisSlots(ranking: GearRanking, settings: GearSettings) {
  const seeker = { faction: settings.faction, classId: settings.classId, level: PRE_RAID_LEVEL };
  const [reputation, world, dungeons, seen, dungeonSeen, api] = await Promise.all([
    loadReputation(),
    loadPreBisWorld(),
    import("../../data/worldMap/classic/classicDungeons.json"),
    loadQuestSeen(),
    import("../../data/dungeons/dungeonQuestsSeen.json"),
    import("../../data/preBis/foreverQuests.json"),
  ]);
  const proofs: ForeverQuestSources = {
    seen: [seen, dungeonSeen.default as unknown as QuestSeenFile],
    api: api.default as unknown as ForeverQuestsFile,
  };

  const rewards = new Map<number, PreBisReward[]>();
  for (const reward of reputation.rewards) {
    const factionName = reputation.factions.get(reward.factionId)?.name ?? "";
    rewards.set(reward.id, [...(rewards.get(reward.id) ?? []), { ...reward, factionName }]);
  }
  const ways = async (itemId: number): Promise<{ ways: PreBisWay[]; bind: PreBisChoice["bind"] }> => {
    const result = await loadItemPage(itemId);
    const page = result.kind === ITEM_PAGE_RESULT.found ? result.page : null;
    return { ways: itemWays(page?.sources ?? null, page?.facts.crafted ?? [], rewards.get(itemId) ?? [], seeker, (quest) => questProof(proofs, quest, itemId)), bind: page?.facts.bind ?? null };
  };
  // Pattern / formula items aren't in the gear list: their sources are in the crafting guides' data.
  const recipeWays = async (profession: CraftingProfession, itemId: number): Promise<PreBisWay[]> => {
    const { sources } = await loadCraftingData(profession);
    const found = sources.recipe(itemId);
    const known = {
      sources: found,
      quests: found.quests.map((q) => ({ ...q, minLevel: q.level, classes: "", hasPage: true, start: null })),
      instanceDrops: sources.recipeInstanceDrops(itemId),
      moreInstanceDrops: 0,
    };
    return itemWays(known, [], rewards.get(itemId) ?? [], seeker, (quest) => questProof(proofs, quest, itemId));
  };

  // Unknown-source epics are ranked apart on Best gear; here they're candidates too, since an item page or a
  // reputation list may know a source the gear list doesn't.
  const slotChoices = ranking.slots.map((slot) => ({
    slotLabel: slot.group.label,
    wanted: PRE_BIS_DOUBLE_SLOTS.has(slot.group.id) ? 2 : 1,
    items: [...slot.top, ...slot.unknownEpics].sort((a, b) => b.score - a.score),
  }));
  const choices = new Map<number, PreBisChoice>();
  await Promise.all(
    slotChoices
      .flatMap((s) => s.items)
      .map(async (ranked) => {
        choices.set(ranked.item.id, { ranked, ...(await ways(ranked.item.id)) });
      }),
  );
  const slots = preBisSlots(slotChoices, (id) => choices.get(id) as PreBisChoice);
  const shown = slots.flatMap((s) => [s.pick, s.fallback].filter((c): c is PreBisChoice => c !== null));

  const spots = new Map(
    world.questGivers.map((poi) => [
      poi.name,
      { zoneId: poi.zone, zoneName: world.zoneById.get(poi.zone)?.name ?? "", subzone: poi.subzone, x: poi.x, y: poi.y },
    ]),
  );
  const questIds = new Set(shown.flatMap((c) => c.ways.flatMap((w) => (w.kind === "quest" && w.hasPage ? [w.questId] : []))));
  const chains = new Map<number, PreBisQuestStep[]>();
  const rewardChoices = new Map<number, number[]>();
  await Promise.all(
    [...questIds].map(async (id) => {
      const { quest } = await loadQuestDetail(id);
      if (!quest) return;
      rewardChoices.set(id, quest.choices.map((c) => c.id));
      const before = await Promise.all(quest.chain.map((step) => loadQuestDetail(step.id)));
      const all = [...before.flatMap((b) => (b.quest ? [b.quest] : [])), quest];
      chains.set(id, all.map((q) => preBisQuestStep(q, settings.faction, (name) => spots.get(name) ?? null, questProof(proofs, q.id, null))));
    }),
  );

  const patterns: PreBisPlan["patterns"] extends ReadonlyMap<number, infer V> ? Map<number, V> : never = new Map();
  await Promise.all(
    shown.map(async (choice) => {
      for (const way of choice.ways) {
        if (way.kind !== "crafted" || way.craft.learn !== "item") continue;
        const data = await loadCraftingData(way.craft.profession);
        const learn = data.recipes.get(way.craft.spell)?.learn;
        const formula = learn ? formulaOf(learn) : null;
        if (!formula) continue;
        patterns.set(choice.ranked.item.id, { itemId: formula.itemId, name: formula.name, ways: await recipeWays(way.craft.profession, formula.itemId) });
      }
    }),
  );

  const instances = preBisInstances(dungeons.default, (id) => world.zoneById.get(id)?.name ?? "");
  const clashes = preBisRewardClashes(slots, rewardChoices);
  return { slots, clashes, chains, patterns, instances, world, recipeWays };
}

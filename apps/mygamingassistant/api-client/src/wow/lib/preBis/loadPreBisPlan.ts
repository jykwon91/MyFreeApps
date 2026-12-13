import { CLASS_PROFICIENCIES } from "../../data/gear/classProficiencies";
import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";
import { PRE_BIS_CHOICES_PER_SLOT, PRE_BIS_DOUBLE_SLOTS } from "../../data/preBis/preBisConfig";
import { ENCHANT_PICKS, WIZARD_OIL_SPELLS } from "../../data/preBis/preBisEnchants";
import { loadCraftingData } from "../../crafting/loadCraftingData";
import { rankPreRaid } from "../../gear/rankGear";
import { resolveWeights } from "../../scoring/resolveWeights";
import { loadWorldMap } from "../../worldMap/loadWorldMap";
import { loadItemPage } from "../itemPages/itemPageLoader";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import { loadReputation } from "../reputation/loadReputation";
import { formulaOf } from "./formulaOf";
import { isPreRaidWay, itemWays } from "./itemWays";
import { preBisEnchantSlots, type ScoredRecipe } from "./preBisEnchantSlots";
import { preBisInstances } from "./preBisInstances";
import { preBisQuestStep } from "./preBisQuestSteps";
import { preBisRewardClashes } from "./preBisRewardClashes";
import { preBisSlots } from "./preBisSlots";
import { questProof } from "./questProof";
import { loadQuestSeen } from "../quests/loadQuestSeen";
import type { ClientItem } from "../../types/clientItem";
import type { CraftingProfession } from "../../types/crafting";
import type { GearData } from "../../types/gearData";
import type { ForeverQuestSources } from "../../types/preBis/foreverQuestSources";
import type { ForeverQuestsFile } from "../../types/preBis/foreverQuestsFile";
import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import type { GearSettings } from "../../types/gearSettings";
import { ITEM_PAGE_RESULT } from "../../types/itemPages/itemPageResultKind";
import type { PreBisChoice } from "../../types/preBis/preBisChoice";
import type { PreBisEnchant } from "../../types/preBis/preBisEnchant";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisReward } from "../../types/preBis/preBisReward";
import type { PreBisWay } from "../../types/preBis/preBisWay";

/** Builds the plan for one class, spec and faction from the item, quest, reputation, crafting and World Map data. */
export async function loadPreBisPlan(items: readonly ClientItem[], gear: GearData, settings: GearSettings): Promise<PreBisPlan> {
  const seeker = { faction: settings.faction, classId: settings.classId, level: PRE_RAID_LEVEL };
  const ranking = rankPreRaid(items, gear, { ...settings, includePvp: false }, undefined, PRE_BIS_CHOICES_PER_SLOT);
  const [reputation, world, dungeons, enchanting, seen, dungeonSeen, api] = await Promise.all([
    loadReputation(),
    loadWorldMap(),
    import("../../data/worldMap/classic/classicDungeons.json"),
    loadCraftingData("enchanting"),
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
      quests: found.quests.map((q) => ({ ...q, minLevel: q.level, classes: "", hasPage: true })),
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
      chains.set(id, all.map((q) => preBisQuestStep(q, (name) => spots.get(name) ?? null, questProof(proofs, q.id, null))));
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

  const enchantOf = async ({ recipe, score }: ScoredRecipe): Promise<PreBisEnchant> => {
    const formula = formulaOf(recipe.learn);
    return { recipe, score, formulaWays: formula ? await recipeWays("enchanting", formula.itemId) : [] };
  };
  // A formula every known source of which is a raid can't be had before raiding.
  const raidSpells = new Set<number>();
  await Promise.all(
    ENCHANT_PICKS.map(async ({ spell }) => {
      const recipe = enchanting.recipes.get(spell);
      const formula = recipe && formulaOf(recipe.learn);
      if (!formula) return;
      const found = await recipeWays("enchanting", formula.itemId);
      if (found.length > 0 && !found.some(isPreRaidWay)) raidSpells.add(spell);
    }),
  );
  const { weights } = resolveWeights({ classId: settings.classId, specId: settings.specId, bracket: "level60", currentHitPct: null });
  const enchants = await Promise.all(
    preBisEnchantSlots(enchanting.file.recipes, weights, raidSpells, CLASS_PROFICIENCIES[settings.classId].shield).map(async ({ slot, best, cheaper, raidOnly }) => ({
      slot,
      best: await enchantOf(best),
      cheaper: cheaper ? await enchantOf(cheaper) : null,
      raidOnlyName: raidOnly?.recipe.name ?? null,
    })),
  );
  const casts = (weights.stats.spell_damage ?? 0) + (weights.stats.spell_power ?? 0) > 0;
  const oilRecipes = WIZARD_OIL_SPELLS.flatMap((spell) => enchanting.recipes.get(spell) ?? []);
  const oils = casts ? await Promise.all(oilRecipes.map((recipe) => enchantOf({ recipe, score: 0 }))) : [];

  const instances = preBisInstances(dungeons.default, (id) => world.zoneById.get(id)?.name ?? "");
  const clashes = preBisRewardClashes(slots, rewardChoices);
  return { slots, clashes, enchants, oils, chains, patterns, instances, world };
}

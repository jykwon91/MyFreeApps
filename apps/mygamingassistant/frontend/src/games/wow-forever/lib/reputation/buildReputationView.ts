import { canBuyFrom } from "@/games/wow-forever/food/recipeSources";
import { rewardFit } from "@/games/wow-forever/lib/reputation/rewardFit";
import type { ClientItemList } from "@/games/wow-forever/types/clientItemList";
import type { ItemScorer } from "@/games/wow-forever/types/itemCompare/itemScorer";
import type { FactionRewards } from "@/games/wow-forever/types/reputation/factionRewards";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";
import type { ReputationFilters } from "@/games/wow-forever/types/reputation/reputationFilters";
import type { ReputationView } from "@/games/wow-forever/types/reputation/reputationView";
import { REWARD_SHOW } from "@/games/wow-forever/types/reputation/rewardShow";
import { REWARD_TAG, type RewardTag } from "@/games/wow-forever/types/reputation/rewardTag";
import type { RewardViewer } from "@/games/wow-forever/types/reputation/rewardViewer";
import type { TaggedReward } from "@/games/wow-forever/types/reputation/taggedReward";

const TAG_ORDER: readonly RewardTag[] = [REWARD_TAG.class, REWARD_TAG.profession, REWARD_TAG.general, REWARD_TAG.other];

function passesShow(tag: RewardTag, filters: ReputationFilters): boolean {
  if (filters.show === REWARD_SHOW.all) return true;
  if (filters.show === REWARD_SHOW.mine) return tag !== REWARD_TAG.other;
  return tag === filters.show;
}

function byStanding(a: TaggedReward, b: TaggedReward): number {
  return (
    a.reward.rankIndex - b.reward.rankIndex ||
    TAG_ORDER.indexOf(a.fit.tag) - TAG_ORDER.indexOf(b.fit.tag) ||
    a.reward.name.localeCompare(b.reward.name)
  );
}

/**
 * The rewards the viewer's side can earn and use, tagged for them, filtered and grouped by
 * faction (factions by name; rewards lowest standing first, then the ones for them first). A picked
 * faction the viewer's side can't earn is ignored.
 */
export function buildReputationView(
  data: ReputationData,
  items: ClientItemList,
  viewer: RewardViewer,
  filters: ReputationFilters,
  score: ItemScorer,
): ReputationView {
  const tagCounts: Record<RewardTag, number> = { class: 0, profession: 0, general: 0, other: 0 };
  const byFaction = new Map<number, TaggedReward[]>();
  const sideFactions = new Set<number>();
  // A faction picked while on the other side would leave nothing, so it's ignored.
  const picked = filters.factionId === null ? undefined : data.factions.get(filters.factionId);
  const factionId = picked && canBuyFrom(picked.side, viewer.faction) ? picked.id : null;
  let otherSide = 0;
  let shown = 0;
  for (const reward of data.rewards) {
    const faction = data.factions.get(reward.factionId);
    if (!faction || !canBuyFrom(faction.side, viewer.faction) || !canBuyFrom(reward.side, viewer.faction)) {
      otherSide += 1;
      continue;
    }
    sideFactions.add(faction.id);
    const item = items.byId.get(reward.id);
    const fit = rewardFit(reward, viewer, item, score);
    tagCounts[fit.tag] += 1;
    if (!passesShow(fit.tag, filters) || (factionId !== null && factionId !== faction.id)) continue;
    shown += 1;
    const list = byFaction.get(faction.id) ?? [];
    list.push({ reward, fit, item });
    byFaction.set(faction.id, list);
  }
  const groups: FactionRewards[] = [...byFaction.entries()].flatMap(([id, rewards]) => {
    const faction = data.factions.get(id);
    return faction ? [{ faction, rewards: rewards.sort(byStanding), earn: data.earn.get(id) ?? null }] : [];
  });
  groups.sort((a, b) => a.faction.name.localeCompare(b.faction.name));
  const factions = [...sideFactions].flatMap((id) => data.factions.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name));
  return { groups, shown, otherSide, tagCounts, factions };
}

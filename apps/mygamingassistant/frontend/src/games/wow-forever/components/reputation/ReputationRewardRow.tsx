import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import RewardFitChip from "@/games/wow-forever/components/reputation/RewardFitChip";
import RewardVendorLine from "@/games/wow-forever/components/reputation/RewardVendorLine";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { priceText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { TaggedReward } from "@mygamingassistant/api-client/wow/types/reputation/taggedReward";
import { NO_SOURCE_VENDOR_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ReputationRewardRowProps {
  entry: TaggedReward;
  faction: PlayerFaction;
}

/** One reward: name and tag, the standing it needs and its price, what it teaches, and who sells it. */
export default function ReputationRewardRow({ entry, faction }: ReputationRewardRowProps) {
  const { reward, fit, item } = entry;
  const fact = reward.classicOnly ? PROVENANCE.classic : PROVENANCE.client;
  const price = priceText(reward.price);
  const vendors = reward.vendors.filter((v) => v.faction === FACTION.neutral || v.faction === faction);
  const quests = reward.quests.filter((q) => q.side === FACTION.neutral || q.side === faction);
  const unsourced = vendors.length === 0 && quests.length === 0;
  return (
    <li className="space-y-2 border-t pt-3 first:border-t-0 first:pt-0" data-testid="reputation-reward" data-item-id={reward.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className={`min-w-0 font-medium ${QUALITY_TEXT_CLASSES[reward.quality]}`}>
          <ItemNameLink itemId={reward.id} name={reward.name} item={item} withIcon />
        </p>
        <RewardFitChip fit={fit} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className={DETAIL_CHIP} data-testid="reward-standing">{reward.rank}</span>
        <span>{price ?? REPUTATION_TEXT.priceUnknown}</span>
        {item && item.requiredLevel > 0 ? <span>Level {item.requiredLevel}</span> : null}
        {reward.skill !== null ? <span>Needs skill {reward.skill}</span> : null}
        {reward.bindOnPickup ? <span>Binds when picked up</span> : null}
        <ProvenanceBadge provenance={fact} />
      </p>
      {reward.teaches ? (
        <p className="text-sm text-muted-foreground">
          Teaches{" "}
          {reward.teaches.itemId !== null ? (
            <ItemNameLink itemId={reward.teaches.itemId} name={reward.teaches.name} withIcon />
          ) : (
            reward.teaches.name
          )}
        </p>
      ) : null}
      {reward.classicOnly ? <p className="text-xs text-muted-foreground">{REPUTATION_TEXT.classicOnly}</p> : null}
      {vendors.length > 0 ? (
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Sold by <ProvenanceBadge {...NO_SOURCE_VENDOR_TAG} />
          </p>
          <ul className="space-y-2">
            {vendors.map((v) => (
              <RewardVendorLine key={`${v.npcId}-${v.spot?.zoneId ?? v.instance}-${v.spot?.x ?? 0}`} vendor={v} />
            ))}
          </ul>
        </div>
      ) : null}
      {quests.length > 0 ? (
        <div className="space-y-1" data-testid="reward-quests">
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Quest reward <ProvenanceBadge provenance={PROVENANCE.classic} />
          </p>
          <ul className="text-sm">
            {quests.map((q) => (
              <li key={q.id}>
                {q.title} <span className="text-muted-foreground">· level {q.level}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {unsourced ? (
        <p className="text-xs text-muted-foreground" data-testid="reward-no-source">
          {REPUTATION_TEXT.noVendor}
        </p>
      ) : null}
    </li>
  );
}

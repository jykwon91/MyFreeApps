import { NO_SOURCE_VENDOR_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { rewardFacts } from "@mygamingassistant/api-client/wow/lib/reputation/rewardFacts";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { TaggedReward } from "@mygamingassistant/api-client/wow/types/reputation/taggedReward";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_TEST_IDS, REWARD_ICON_SIZE } from "../../../constants/wowReputation";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RewardFitChip from "./RewardFitChip";
import RewardVendorLine from "./RewardVendorLine";

interface ReputationRewardRowProps {
  entry: TaggedReward;
  faction: PlayerFaction;
}

/** One reward: name and tag, the standing it needs and its price, what it teaches, and who sells it. */
function ReputationRewardRow({ entry, faction }: ReputationRewardRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { reward, fit, item } = entry;
  const vendors = reward.vendors.filter((v) => v.faction === FACTION.neutral || v.faction === faction);
  const quests = reward.quests.filter((q) => q.side === FACTION.neutral || q.side === faction);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const heading = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm } as const;
  return (
    <View style={{ gap: spacing.sm }} testID={REPUTATION_TEST_IDS.reward}>
      <ItemNameWithIcon itemId={reward.id} name={reward.name} size={REWARD_ICON_SIZE} />
      <RewardFitChip fit={fit} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <View testID={REPUTATION_TEST_IDS.standing}>
          <Chip label={reward.rank} />
        </View>
        {rewardFacts(reward, item).map((fact) => (
          <Text key={fact} style={small}>
            {fact}
          </Text>
        ))}
        <ProvenanceBadge provenance={reward.classicOnly ? PROVENANCE.classic : PROVENANCE.client} />
      </View>
      {reward.teaches ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={small}>{REPUTATION_MESSAGES.teaches}</Text>
          {reward.teaches.itemId !== null ? (
            <ItemNameWithIcon itemId={reward.teaches.itemId} name={reward.teaches.name} size={REWARD_ICON_SIZE} />
          ) : (
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{reward.teaches.name}</Text>
          )}
        </View>
      ) : null}
      {reward.classicOnly ? <Text style={small}>{REPUTATION_TEXT.classicOnly}</Text> : null}
      {vendors.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <View style={heading}>
            <Text accessibilityRole="header" style={{ ...small, fontWeight: "600" }}>
              {REPUTATION_MESSAGES.soldBy}
            </Text>
            <ProvenanceBadge {...NO_SOURCE_VENDOR_TAG} />
          </View>
          {vendors.map((v) => (
            <RewardVendorLine key={`${v.npcId}-${v.spot?.zoneId ?? v.instance}-${v.spot?.x ?? 0}`} vendor={v} />
          ))}
        </View>
      ) : null}
      {quests.length > 0 ? (
        <View style={{ gap: spacing.xs }} testID={REPUTATION_TEST_IDS.quests}>
          <View style={heading}>
            <Text accessibilityRole="header" style={{ ...small, fontWeight: "600" }}>
              {REPUTATION_MESSAGES.questReward}
            </Text>
            <ProvenanceBadge provenance={PROVENANCE.classic} />
          </View>
          {quests.map((q) => (
            <Text key={q.id} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {q.title}
              <Text style={small}> · level {q.level}</Text>
            </Text>
          ))}
        </View>
      ) : null}
      {vendors.length === 0 && quests.length === 0 ? (
        <Text style={small} testID={REPUTATION_TEST_IDS.noSource}>
          {REPUTATION_TEXT.noVendor}
        </Text>
      ) : null}
    </View>
  );
}

export default memo(ReputationRewardRow);

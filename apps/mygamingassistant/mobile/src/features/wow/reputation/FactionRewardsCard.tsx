import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { REPUTATION_REWARDS_SHOWN } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { FactionRewards } from "@mygamingassistant/api-client/wow/types/reputation/factionRewards";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, ListSeparator, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_TEST_IDS } from "../../../constants/wowReputation";
import CappedList from "../shared/CappedList";
import FactionEarn from "./FactionEarn";
import ReputationRewardRow from "./ReputationRewardRow";

interface FactionRewardsCardProps {
  group: FactionRewards;
  faction: PlayerFaction;
}

/** One faction: its name, side and reward count, how to earn it, and its rewards (the first few, the rest behind "Show all"). */
function FactionRewardsCard({ group, faction }: FactionRewardsCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { rewards } = group;
  return (
    <View
      style={{ gap: spacing.md, marginBottom: spacing.lg, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={REPUTATION_TEST_IDS.faction}
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {group.faction.name}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          {group.faction.side !== FACTION.neutral ? <Chip label={FACTION_NAME[group.faction.side]} /> : null}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{REPUTATION_MESSAGES.rewards(rewards.length)}</Text>
        </View>
      </View>
      <FactionEarn earn={group.earn} faction={faction} factionName={group.faction.name} />
      <CappedList
        isButtonNamed
        items={rewards}
        keyOf={(entry) => entry.reward.id}
        noun={REPUTATION_MESSAGES.rewardsNoun}
        preview={REPUTATION_REWARDS_SHOWN}
        renderItem={(entry) => (
          <View>
            <ListSeparator />
            <View style={{ paddingVertical: spacing.md }}>
              <ReputationRewardRow entry={entry} faction={faction} />
            </View>
          </View>
        )}
      />
    </View>
  );
}

export default memo(FactionRewardsCard);

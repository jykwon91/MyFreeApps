import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LegacyReward } from "@mygamingassistant/api-client/wow/types/legacy/legacyReward";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEGACY_REWARD_ICON_SIZE, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import GameIcon from "../shared/GameIcon";

interface LegacyRewardsProps {
  rewards: readonly LegacyReward[];
  rankMax: number;
}

/** The account rank's reward track, lowest rank first. */
export default function LegacyRewards({ rewards, rankMax }: LegacyRewardsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={LEGACY_TEST_IDS.rewards}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {LEGACY_COPY.rewards.heading}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LEGACY_COPY.rewards.intro(rankMax)}</Text>
      {rewards.map((reward) => (
        <View
          key={reward.rank}
          style={{ flexDirection: "row", gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={LEGACY_TEST_IDS.reward}
        >
          <GameIcon icon={fileIcon(reward.icon)} kind="item" size={LEGACY_REWARD_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{LEGACY_COPY.rewards.rank(reward.rank)}</Text>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{reward.name}</Text>
            {reward.lines.map((line) => (
              <Text key={line} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{line}</Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

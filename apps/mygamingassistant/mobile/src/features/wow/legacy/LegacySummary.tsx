import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEGACY_SHEET_ICON_SIZE, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import GameIcon from "../shared/GameIcon";

interface LegacySummaryProps {
  cap: number;
  spent: number;
  earned: number;
  pointIcon: number;
  firstRewardRank: number | null;
}

/** The card over the planner: this character's spending, the account's ticked points and the rank, then the account-wide note. */
export default function LegacySummary({ cap, spent, earned, pointIcon, firstRewardRank }: LegacySummaryProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const heading = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  const big = { fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground } as const;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  const divider = { borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md } as const;
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={LEGACY_TEST_IDS.summary}>
      <View style={{ gap: spacing.xs }}>
        <Text style={heading}>{LEGACY_COPY.summary.character}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <GameIcon icon={fileIcon(pointIcon)} size={LEGACY_SHEET_ICON_SIZE} />
          <Text style={big} testID={LEGACY_TEST_IDS.spent}>{LEGACY_COPY.summary.spent(spent, cap)}</Text>
        </View>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{LEGACY_COPY.summary.left(cap - spent)}</Text>
      </View>
      <View style={[{ gap: spacing.xs }, divider]}>
        <Text style={heading}>{LEGACY_COPY.summary.earnedHeading}</Text>
        <Text style={big} testID={LEGACY_TEST_IDS.earned}>{LEGACY_COPY.summary.earned(earned)}</Text>
        <Text style={note}>{earned > 0 ? LEGACY_COPY.summary.earnedSpend(Math.min(earned, cap)) : LEGACY_COPY.summary.earnedNone}</Text>
      </View>
      <View style={[{ gap: spacing.xs }, divider]}>
        <Text style={heading}>{LEGACY_COPY.summary.rank}</Text>
        <Text style={big}>{firstRewardRank !== null ? LEGACY_COPY.summary.firstReward(firstRewardRank) : LEGACY_COPY.summary.noRewards}</Text>
        <Text style={note}>{LEGACY_COPY.summary.howRankGoesUp}</Text>
      </View>
      <Text style={[note, divider]}>{LEGACY_COPY.summary.accountWide(cap)}</Text>
    </View>
  );
}

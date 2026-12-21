import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import type { RankedItem } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import CompareItemName from "./CompareItemName";

interface CompareRankedRowProps {
  entry: RankedItem;
  rank: number;
}

/** One item in the ranking: its place, name, score, a bar for how close it is to the best, and any notes on its score. */
export default function CompareRankedRow({ entry, rank }: CompareRankedRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  const width = `${Math.max(0, Math.min(100, entry.pctOfBest))}%` as const;
  return (
    <View style={{ gap: spacing.xs }} testID={COMPARE_TEST_IDS.rankedRow}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{COMPARE_COPY.rankLabel(rank)}</Text>
        <View style={{ flex: 1 }}>
          <CompareItemName item={entry.item} size={COMPARE_ICON_SIZE} />
        </View>
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{COMPARE_COPY.rankedScore(entry.score.total, entry.pctOfBest)}</Text>
      <View importantForAccessibility="no-hide-descendants" style={{ height: spacing.sm, borderRadius: radius.full, backgroundColor: colors.muted }}>
        <View style={{ height: spacing.sm, borderRadius: radius.full, backgroundColor: colors.primary, width }} />
      </View>
      {entry.score.notes.map((note, at) => (
        <Text key={`${at}-${note}`} style={{ fontSize: fontSize.sm, color: tones.warning }}>
          {note}
        </Text>
      ))}
    </View>
  );
}

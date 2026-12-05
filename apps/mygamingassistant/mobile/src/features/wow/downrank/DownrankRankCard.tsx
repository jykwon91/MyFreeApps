import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { DOWNRANK_PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { downrankRankFigures, downrankRankLevelLine, isBestRank } from "@mygamingassistant/api-client/wow/lib/downrank/downrankRankFacts";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import type { DownrankRow } from "@mygamingassistant/api-client/wow/types/downrank/downrankRow";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROVENANCE_BADGE_HIT_SLOP } from "../../../constants/provenance";
import { DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import DownrankBestChips from "./DownrankBestChips";
import DownrankFigureCell from "./DownrankFigureCell";

interface DownrankRankCardProps {
  row: DownrankRow;
  best: DownrankBest;
  amountWord: string;
}

/** One rank worked out: what decides between ranks first, then what those are made from. A rank above the character is greyed. */
export default function DownrankRankCard({ row, best, amountWord }: DownrankRankCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const figures = downrankRankFigures(row, amountWord);
  const text = row.learnable ? colors.foreground : colors.mutedForeground;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: isBestRank(best, row.rank.rank) ? colors.foreground : colors.border,
        borderStyle: row.learnable ? "solid" : "dashed",
        backgroundColor: row.learnable ? colors.card : colors.background,
      }}
      testID={DOWNRANK_TEST_IDS.card}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: PROVENANCE_BADGE_HIT_SLOP }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: text }}>
          {DOWNRANK_COPY.rankNumber(row.rank.rank)}
        </Text>
        {row.rank.from === "classic" ? <ProvenanceBadge detail={DOWNRANK_PROVENANCE_DETAIL.classicRank} provenance={PROVENANCE.classic} /> : null}
        <DownrankBestChips best={best} rank={row.rank.rank} />
      </View>
      <Text style={muted}>{downrankRankLevelLine(row)}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm }}>
        {figures.headline.map((figure) => (
          <DownrankFigureCell color={text} figure={figure} key={figure.key} />
        ))}
      </View>
      <View style={{ gap: spacing.xs }}>
        {figures.detail.map((figure) => (
          <Text key={figure.key} style={muted}>
            {figure.term}: {figure.value}
          </Text>
        ))}
      </View>
    </View>
  );
}

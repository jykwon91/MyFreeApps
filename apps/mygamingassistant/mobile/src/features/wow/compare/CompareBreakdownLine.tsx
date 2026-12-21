import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { bestCellIndex, breakdownCellText, isOverHitCap } from "@mygamingassistant/api-client/wow/lib/compare/breakdownText";
import type { BreakdownLine, RankedItem } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_MESSAGES, COMPARE_ROW_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import CompareItemName from "./CompareItemName";

interface CompareBreakdownLineProps {
  line: BreakdownLine;
  ranked: readonly RankedItem[];
}

/** One stat of the breakdown: what each item has of it and what that scores. The item with the most is marked in words. */
export default function CompareBreakdownLine({ line, ranked }: CompareBreakdownLineProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  const best = bestCellIndex(line);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={COMPARE_TEST_IDS.breakdownLine}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {line.label}
      </Text>
      {line.cells.map((cell, index) => {
        const entry = ranked[index];
        const text = breakdownCellText(cell);
        return (
          <View key={entry.item.id} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <CompareItemName item={entry.item} size={COMPARE_ROW_ICON_SIZE} />
              </View>
              {best === index ? <Chip label={COMPARE_MESSAGES.best} tone="success" /> : null}
            </View>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{text}</Text>
            {cell && isOverHitCap(cell) ? <Text style={{ fontSize: fontSize.sm, color: tones.warning }}>{COMPARE_COPY.overHitCap}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

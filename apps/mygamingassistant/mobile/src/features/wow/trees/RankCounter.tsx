import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TREE_CELL_COUNTER_MAX_SCALE, TREE_CELL_COUNTER_OFFSET_PX } from "../../../constants/wowTreeCellStyles";
import { useTreeCellColors } from "../../../hooks/useTreeCellColors";
import type { TreeCellState } from "../../../types/TreeCellState";

interface RankCounterProps {
  rank: number;
  max: number;
  state: TreeCellState;
  /** What the badge says in place of "rank/max" (a placeholder's "?"). */
  text?: string;
}

/** "2/5" at a cell's corner. The cell says its rank in words, so a screen reader skips this. */
export default function RankCounter({ rank, max, state, text }: RankCounterProps) {
  const { colors, fontSize, radius } = useTheme();
  const { cells } = useTreeCellColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        right: TREE_CELL_COUNTER_OFFSET_PX,
        bottom: TREE_CELL_COUNTER_OFFSET_PX,
        paddingHorizontal: 4,
        borderWidth: 1,
        borderRadius: radius.sm,
        borderColor: colors.border,
        backgroundColor: colors.card,
      }}
    >
      <Text maxFontSizeMultiplier={TREE_CELL_COUNTER_MAX_SCALE} numberOfLines={1} style={{ fontSize: fontSize.xs, fontWeight: "600", color: cells[state].counter }}>
        {text ?? `${rank}/${max}`}
      </Text>
    </View>
  );
}

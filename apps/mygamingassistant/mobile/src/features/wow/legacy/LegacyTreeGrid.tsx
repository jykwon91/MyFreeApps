import { talentCellOffset } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import { addBlock, isNodeOpen, treeSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import type { LegacyPlan } from "@mygamingassistant/api-client/wow/types/legacy/legacyPlan";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import { TALENT_MESSAGES } from "../../../constants/wowTalents";
import { legacyArrowLines } from "../../../utils/legacyArrowLines";
import { legacyGridPx } from "../../../utils/legacyGridPx";
import TreeArrows from "../trees/TreeArrows";
import LegacyNodeCell from "./LegacyNodeCell";

interface LegacyTreeGridProps {
  data: LegacyData;
  plan: LegacyPlan;
  treeIndex: number;
  cols: number;
  rows: number;
  /** The picked node in this tree, or null. */
  picked: number | null;
  onAdd: (node: number) => void;
  onRemove: (node: number) => void;
  onShowDetails: (node: number) => void;
}

/** One tree on the game's grid under its heading: the links under the cells, and the cells at their places. */
export default function LegacyTreeGrid({ data, plan, treeIndex, cols, rows, picked, onAdd, onRemove, onShowDetails }: LegacyTreeGridProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tree = data.trees[treeIndex];
  const ranks = plan[treeIndex];
  const { width, height } = legacyGridPx(cols, rows);
  return (
    <View style={{ gap: spacing.md, alignItems: "center" }} testID={LEGACY_TEST_IDS.tree}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }} testID={LEGACY_TEST_IDS.treeHeading}>
        {TALENT_MESSAGES.treeHeading(tree.name, treeSpent(ranks))}
      </Text>
      <View style={{ width, height }} testID={LEGACY_TEST_IDS.grid}>
        <TreeArrows height={height} lines={legacyArrowLines(tree)} width={width} />
        {tree.nodes.map((node, index) => {
          const { left, top } = talentCellOffset(node.row, node.col);
          const isOpen = isNodeOpen(tree, ranks, index);
          return (
            <LegacyNodeCell
              isOpen={isOpen}
              isPicked={picked === index}
              key={node.id}
              left={left}
              lockedReason={isOpen && !node.comingLater ? null : addBlock(data.trees, plan, data.cap, treeIndex, index)}
              node={node}
              onAdd={() => onAdd(index)}
              onRemove={() => onRemove(index)}
              onShowDetails={() => onShowDetails(index)}
              rank={ranks[index]}
              top={top}
            />
          );
        })}
      </View>
    </View>
  );
}

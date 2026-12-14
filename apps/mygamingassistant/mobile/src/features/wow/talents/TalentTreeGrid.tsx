import { TALENT_GRID_HEIGHT_PX, TALENT_GRID_WIDTH_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { talentCellOffset } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import { talentBlockMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentBlockMessage";
import { talentCellState } from "@mygamingassistant/api-client/wow/lib/talents/talentCellState";
import { treeTierLine } from "@mygamingassistant/api-client/wow/lib/talents/treeTierLine";
import { addBlock, treePoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import type { TalentBuild } from "@mygamingassistant/api-client/wow/types/talents/talentBuild";
import type { TalentTree } from "@mygamingassistant/api-client/wow/types/talents/talentTree";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import { talentArrowLines } from "../../../utils/talentArrowLines";
import TreeArrows from "../trees/TreeArrows";
import TalentCell from "./TalentCell";

interface TalentTreeGridProps {
  trees: readonly TalentTree[];
  treeIndex: number;
  build: TalentBuild;
  level: number;
  /** The picked talent in this tree, or null. */
  picked: number | null;
  onAdd: (talent: number) => void;
  onRemove: (talent: number) => void;
  onShowDetails: (talent: number) => void;
}

/** One tree in the game's grid, 4 columns by 7 rows, under its heading: arrows under the cells, and the cells in reading order. */
export default function TalentTreeGrid({ trees, treeIndex, build, level, picked, onAdd, onRemove, onShowDetails }: TalentTreeGridProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tree = trees[treeIndex];
  const ranks = build[treeIndex];
  return (
    <View style={{ gap: spacing.md, alignItems: "center" }} testID={TALENTS_TEST_IDS.tree}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }} testID={TALENTS_TEST_IDS.treeHeading}>
        {TALENT_MESSAGES.treeHeading(tree.name, treePoints(build, treeIndex))}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, textAlign: "center" }} testID={TALENTS_TEST_IDS.tierLine}>
        {treeTierLine(tree, ranks)}
      </Text>
      <View style={{ width: TALENT_GRID_WIDTH_PX, height: TALENT_GRID_HEIGHT_PX }} testID={TALENTS_TEST_IDS.grid}>
        <TreeArrows height={TALENT_GRID_HEIGHT_PX} lines={talentArrowLines(tree, ranks)} width={TALENT_GRID_WIDTH_PX} />
        {tree.talents.map((talent, index) => {
          const { left, top } = talentCellOffset(talent.tier, talent.column);
          const state = talentCellState(trees, build, treeIndex, index, level);
          const block = state === "locked" ? addBlock(trees, build, treeIndex, index, level) : null;
          return (
            <TalentCell
              isPicked={picked === index}
              key={talent.id}
              lockedReason={block ? talentBlockMessage(block, tree) : null}
              left={left}
              onAdd={() => onAdd(index)}
              onRemove={() => onRemove(index)}
              onShowDetails={() => onShowDetails(index)}
              rank={ranks[index]}
              state={state}
              talent={talent}
              top={top}
            />
          );
        })}
      </View>
    </View>
  );
}

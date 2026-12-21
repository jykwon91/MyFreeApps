import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { legacyNodeLabel, legacyNodeState, legacyNodeValue } from "@mygamingassistant/api-client/wow/lib/legacy/legacyNodeLabels";
import type { LegacyNode } from "@mygamingassistant/api-client/wow/types/legacy/legacyNode";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { TALENT_CELL_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { LEGACY_MESSAGES, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import { TALENT_ICON_SIZE, TALENT_MESSAGES } from "../../../constants/wowTalents";
import { legacyCellState } from "../../../utils/legacyCellState";
import GameIcon from "../shared/GameIcon";
import SpendCell from "../trees/SpendCell";

interface LegacyNodeCellProps {
  node: LegacyNode;
  rank: number;
  /** Its gate is met. */
  isOpen: boolean;
  isPicked: boolean;
  /** Why a closed cell can't take a point, said as the screen reader moves onto it. */
  lockedReason: string | null;
  left: number;
  top: number;
  onAdd: () => void;
  onRemove: () => void;
  onShowDetails: () => void;
}

/** One Legacy talent's cell: its icon and rank, said in words to a screen reader (the name and state as the label, the rank as the value). */
export default function LegacyNodeCell({ node, rank, isOpen, isPicked, lockedReason, left, top, onAdd, onRemove, onShowDetails }: LegacyNodeCellProps) {
  const nodeState = legacyNodeState(node, rank, isOpen);
  const label = legacyNodeLabel(node, nodeState);
  return (
    <SpendCell
      addLabel={TALENT_MESSAGES.addPointTo(node.name)}
      counterText={node.comingLater ? LEGACY_COPY.placeholderCounter : undefined}
      detailsLabel={TALENT_MESSAGES.whatItDoes}
      hint={lockedReason}
      isPicked={isPicked}
      label={isPicked ? LEGACY_MESSAGES.picked(label) : label}
      left={left}
      onAdd={onAdd}
      onRemove={onRemove}
      onShowDetails={onShowDetails}
      removeLabel={TALENT_MESSAGES.removePointFrom(node.name)}
      size={TALENT_CELL_PX}
      state={legacyCellState(nodeState)}
      testID={LEGACY_TEST_IDS.node}
      top={top}
      value={legacyNodeValue(node, rank)}
    >
      <GameIcon icon={fileIcon(node.icon)} size={TALENT_ICON_SIZE} />
    </SpendCell>
  );
}

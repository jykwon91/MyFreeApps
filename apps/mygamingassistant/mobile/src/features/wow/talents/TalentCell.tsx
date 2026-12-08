import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { talentCellLabel, talentCellValue } from "@mygamingassistant/api-client/wow/lib/talents/talentCellLabel";
import type { Talent } from "@mygamingassistant/api-client/wow/types/talents/talent";
import type { TalentCellState } from "@mygamingassistant/api-client/wow/types/talents/talentCellState";
import { TALENT_CELL_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { TALENT_ICON_SIZE, TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import GameIcon from "../shared/GameIcon";
import SpendCell from "../trees/SpendCell";

interface TalentCellProps {
  talent: Talent;
  rank: number;
  state: TalentCellState;
  isPicked: boolean;
  /** Why a closed cell can't take a point, said as the screen reader moves onto it (the bar, which says it too, comes last in reading order). */
  lockedReason: string | null;
  left: number;
  top: number;
  onAdd: () => void;
  onRemove: () => void;
  onShowDetails: () => void;
}

/** One talent's cell: its icon and rank, said in words to a screen reader (the name and state as the label, the rank as the value). */
export default function TalentCell({ talent, rank, state, isPicked, lockedReason, left, top, onAdd, onRemove, onShowDetails }: TalentCellProps) {
  return (
    <SpendCell
      addLabel={TALENT_MESSAGES.addPoint}
      detailsLabel={TALENT_MESSAGES.whatItDoes}
      hint={lockedReason}
      isPicked={isPicked}
      label={talentCellLabel(talent, state, { picked: isPicked })}
      left={left}
      onAdd={onAdd}
      onRemove={onRemove}
      onShowDetails={onShowDetails}
      removeLabel={TALENT_MESSAGES.removePoint}
      size={TALENT_CELL_PX}
      state={state}
      testID={TALENTS_TEST_IDS.cell}
      top={top}
      value={talentCellValue(rank, talent.ranks.length)}
    >
      <GameIcon icon={fileIcon(talent.icon)} size={TALENT_ICON_SIZE} />
    </SpendCell>
  );
}

import clsx from "clsx";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { TALENT_ICON_LOCKED, TALENT_RANK_TEXT } from "@mygamingassistant/api-client/wow/data/talents/talentCellStyles";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { Talent } from "@mygamingassistant/api-client/wow/types/talents/talent";
import type { TalentCellState } from "@mygamingassistant/api-client/wow/types/talents/talentCellState";

interface TalentCellFaceProps {
  talent: Talent;
  rank: number;
  state: TalentCellState;
}

/** What a talent cell shows: the talent's icon and its rank counter ("2/5"), coloured by state. */
export default function TalentCellFace({ talent, rank, state }: TalentCellFaceProps) {
  return (
    <>
      <GameIcon icon={fileIcon(talent.icon)} size={48} alt="" className={clsx("pointer-events-none", state === "locked" && TALENT_ICON_LOCKED)} />
      <span
        aria-hidden
        className={clsx(
          "absolute -bottom-2 -right-2 rounded border bg-card px-1 text-[11px] font-semibold leading-4 tabular-nums",
          TALENT_RANK_TEXT[state],
        )}
      >
        {rank}/{talent.ranks.length}
      </span>
    </>
  );
}

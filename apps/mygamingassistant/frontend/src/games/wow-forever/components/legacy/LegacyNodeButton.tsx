import clsx from "clsx";
import type { MouseEvent } from "react";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { useLongPress } from "@/games/wow-forever/hooks/useLongPress";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { TALENT_ICON_LOCKED } from "@mygamingassistant/api-client/wow/data/talents/talentCellStyles";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { legacyNodeLabel, legacyNodeState, legacyNodeValue } from "@mygamingassistant/api-client/wow/lib/legacy/legacyNodeLabels";
import type { LegacyNode } from "@mygamingassistant/api-client/wow/types/legacy/legacyNode";

interface LegacyNodeButtonProps {
  node: LegacyNode;
  rank: number;
  /** Its gate isn't met yet: drawn with a dashed border. */
  locked: boolean;
  selected: boolean;
  onAdd: () => void;
  onRemove: () => void;
}

/** One talent: click / tap adds a rank, right-click or a long press takes one out. */
export default function LegacyNodeButton({ node, rank, locked, selected, onAdd, onRemove }: LegacyNodeButtonProps) {
  const { pressProps, consumeLongPress } = useLongPress(onRemove);
  function click() {
    if (consumeLongPress()) return;
    onAdd();
  }

  function contextMenu(event: MouseEvent) {
    event.preventDefault();
    onRemove();
  }

  const state = legacyNodeState(node, rank, !locked);
  return (
    <button
      type="button"
      onClick={click}
      onContextMenu={contextMenu}
      {...pressProps}
      data-testid={`legacy-node-${node.id}`}
      data-rank={rank}
      aria-pressed={selected}
      aria-label={`${legacyNodeLabel(node, state)}, ${legacyNodeValue(node, rank).text}`}
      className={clsx(
        "relative flex h-16 w-16 select-none flex-col items-center justify-center rounded-lg border-2 bg-card touch-manipulation",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        state === "locked" && "border-dashed",
        state === "coming later" && "border-dotted",
        state === "maxed" && "border-amber-500",
        state === "partly spent" && "border-green-600",
        selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      )}
    >
      <GameIcon icon={fileIcon(node.icon)} size={32} alt="" className={clsx((state === "locked" || state === "coming later") && TALENT_ICON_LOCKED)} />
      <span aria-hidden className="absolute -bottom-2 rounded bg-background px-1 text-xs font-semibold tabular-nums border">
        {node.comingLater ? LEGACY_COPY.placeholderCounter : `${rank}/${node.maxRanks}`}
      </span>
    </button>
  );
}

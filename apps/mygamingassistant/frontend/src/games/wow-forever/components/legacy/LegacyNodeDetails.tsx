import { Minus, Plus } from "lucide-react";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LegacyNode } from "@mygamingassistant/api-client/wow/types/legacy/legacyNode";

interface LegacyNodeDetailsProps {
  treeName: string;
  node: LegacyNode;
  rank: number;
  addBlock: string | null;
  removeBlock: string | null;
  onAdd: () => void;
  onRemove: () => void;
}

/** The picked talent: what it does, its rank, what blocks a change, and − / +. */
export default function LegacyNodeDetails({
  treeName,
  node,
  rank,
  addBlock,
  removeBlock,
  onAdd,
  onRemove,
}: LegacyNodeDetailsProps) {
  return (
    <section aria-label="Picked talent" className="space-y-2 rounded-xl border bg-card p-3 sm:p-4" data-testid="legacy-details">
      <div className="flex items-start gap-3">
        <GameIcon icon={fileIcon(node.icon)} size={48} alt="" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{node.comingLater ? LEGACY_COPY.details.comingLater : node.name}</h3>
          <p className="text-sm text-muted-foreground">
            {treeName}
            {node.comingLater ? null : `${LEGACY_COPY.details.separator}rank ${rank} of ${node.maxRanks}`}
            {node.gate > 0 ? `${LEGACY_COPY.details.separator}${LEGACY_COPY.details.opensAfter(node.gate, treeName)}` : null}
          </p>
        </div>
      </div>
      <p className="text-sm">{node.text ?? LEGACY_COPY.details.textMissing}</p>
      {!node.comingLater && node.maxRanks > 1 ? (
        <p className="text-sm text-muted-foreground">
          {LEGACY_COPY.details.perRank}
        </p>
      ) : null}
      {node.comingLater ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRemove}
            disabled={removeBlock !== null}
            aria-label={`Take a point out of ${node.name}`}
            data-testid="legacy-details-remove"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border hover:bg-muted/40 disabled:opacity-40"
          >
            <Minus aria-hidden className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onAdd}
            disabled={addBlock !== null}
            aria-label={`Add a point to ${node.name}`}
            data-testid="legacy-details-add"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border hover:bg-muted/40 disabled:opacity-40"
          >
            <Plus aria-hidden className="h-4 w-4" />
          </button>
          <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="legacy-block">
            {addBlock ?? ""}
          </p>
        </div>
      )}
    </section>
  );
}

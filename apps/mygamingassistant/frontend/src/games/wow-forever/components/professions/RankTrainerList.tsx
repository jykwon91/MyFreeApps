import { useState } from "react";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import TrainerMapLink from "@/games/wow-forever/components/professions/TrainerMapLink";
import { NO_SOURCE_TRAINERS_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { orderRankTrainers } from "@mygamingassistant/api-client/wow/data/professions/rankTrainers";
import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";

/** How many trainers show before "Show all" — keeps a rank-up step short on a phone. */
const VISIBLE = 3;

interface RankTrainerListProps {
  /** "Journeyman Tailoring" — names the list for screen readers. */
  label: string;
  trainers: readonly RankTrainer[];
  /** The player's World Map zone; a trainer there is listed first. */
  zoneId: number | null;
  /** When provided, trainer names become buttons that open the recipe list. */
  onSelectTrainer?: (npcId: number) => void;
}

/** Everyone who teaches a rank to your faction: name, area, coordinates and a map link. */
export default function RankTrainerList({ label, trainers, zoneId, onSelectTrainer }: RankTrainerListProps) {
  const [expanded, setExpanded] = useState(false);
  const ordered = orderRankTrainers(trainers, zoneId);
  const shown = expanded ? ordered : ordered.slice(0, VISIBLE);
  return (
    <div className="space-y-1">
      <ul aria-label={`${label} trainers`} className="space-y-0.5">
        {shown.map((npc) => (
          <li key={npc.npcId} className="flex flex-wrap items-center justify-between gap-x-3">
            <span className="text-sm">
              {onSelectTrainer ? (
                <button
                  type="button"
                  className="font-medium underline decoration-dotted underline-offset-4 hover:decoration-solid min-h-[44px] inline-flex items-center sm:min-h-[32px]"
                  onClick={() => onSelectTrainer(npc.npcId)}
                >
                  {npc.name}
                </button>
              ) : (
                <span className="font-medium">{npc.name}</span>
              )}{" "}
              <span className="text-muted-foreground">
                {npc.where} · {formatCoord(npc.x)}, {formatCoord(npc.y)}
              </span>
            </span>
            <TrainerMapLink npc={npc} />
          </li>
        ))}
      </ul>
      {ordered.length > VISIBLE ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="inline-flex items-center text-sm text-primary underline-offset-2 hover:underline min-h-[44px] sm:min-h-[32px]"
        >
          {expanded ? "Show fewer" : `Show all ${ordered.length} trainers`}
        </button>
      ) : null}
      <p className="text-xs text-muted-foreground">
        <ProvenanceBadge {...NO_SOURCE_TRAINERS_TAG} />
      </p>
    </div>
  );
}

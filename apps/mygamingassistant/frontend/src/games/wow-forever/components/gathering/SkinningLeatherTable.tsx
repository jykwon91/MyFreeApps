import SkinningLeatherRow from "@/games/wow-forever/components/gathering/SkinningLeatherRow";
import type { LeatherBracket } from "@mygamingassistant/api-client/wow/types/gathering/leatherBracket";
import type { SkinBand } from "@mygamingassistant/api-client/wow/types/gathering/skinBand";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { NO_SOURCE_RULE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";

interface SkinningLeatherTableProps {
  leather: readonly LeatherBracket[];
  /** Your band — its brackets are marked. */
  band: Pick<SkinBand, "min" | "max">;
}

/** What each beast level skins into and the skill it takes, collapsed. */
export default function SkinningLeatherTable({ leather, band }: SkinningLeatherTableProps) {
  return (
    <details className="rounded-xl border bg-card" data-testid="leather-table">
      <summary className="cursor-pointer p-3 font-medium min-h-[44px]">Leather by beast level</summary>
      <p className="px-3 text-xs text-muted-foreground">
        Mob levels, what they skin into and the skill rule: <ProvenanceBadge {...NO_SOURCE_RULE_TAG} />
      </p>
      <ul className="divide-y">
        {leather.map((bracket) => (
          <SkinningLeatherRow
            key={bracket.minLevel}
            bracket={bracket}
            yours={bracket.minLevel <= band.max && bracket.maxLevel >= band.min}
          />
        ))}
      </ul>
    </details>
  );
}

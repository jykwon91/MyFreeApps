import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

/** A rank's tooltip: Forever's, else Classic's (tagged), else a note that it can't be read yet. */
export default function SpellRankText({ rank }: { rank: SpellbookRank }) {
  if (rank.text === null) {
    return <p className="text-sm text-muted-foreground">{SPELLBOOK_COPY.noTooltip}</p>;
  }
  return (
    <p className="text-sm break-words">
      {rank.text}
      {rank.textClassic ? (
        <>
          {" "}
          <ProvenanceBadge provenance={PROVENANCE.classic} detail={SPELLBOOK_CLASSIC_DETAIL.text} />
        </>
      ) : null}
    </p>
  );
}

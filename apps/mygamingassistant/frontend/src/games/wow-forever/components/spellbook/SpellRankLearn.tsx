import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";

/** How a rank is learned: the Classic trainer's cost, a quest or a book (each tagged Classic data), or a talent point. */
export default function SpellRankLearn({ rank }: { rank: SpellbookRank }) {
  if (rank.learnedBy === "talent") return <span>Talent point</span>;
  if (rank.learnedBy === "trainer" && rank.cost !== null) {
    return (
      <span className="inline-flex items-center gap-1" data-testid="spell-rank-cost">
        Trainer: {rank.cost > 0 ? formatPrice(rank.cost) : "free"}
        <ProvenanceBadge provenance={PROVENANCE.classic} detail={SPELLBOOK_CLASSIC_DETAIL.cost} />
      </span>
    );
  }
  if (rank.learnedBy === "quest" || rank.learnedBy === "book") {
    return (
      <span className="inline-flex items-center gap-1">
        {rank.learnedBy === "quest" ? "From a quest" : "From a book"}
        <ProvenanceBadge provenance={PROVENANCE.classic} detail={SPELLBOOK_CLASSIC_DETAIL[rank.learnedBy]} />
      </span>
    );
  }
  return null;
}

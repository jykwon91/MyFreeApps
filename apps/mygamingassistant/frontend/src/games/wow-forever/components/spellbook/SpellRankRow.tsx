import SpellRankLearn from "@/games/wow-forever/components/spellbook/SpellRankLearn";
import SpellRankLevel from "@/games/wow-forever/components/spellbook/SpellRankLevel";
import SpellRankText from "@/games/wow-forever/components/spellbook/SpellRankText";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

/** One rank: its label, learn level, how it's learned, then its tooltip. */
export default function SpellRankRow({ rank }: { rank: SpellbookRank }) {
  return (
    <li className="space-y-1 border-t py-2 first:border-t-0" data-testid="spell-rank">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {rank.label ? <span className="font-medium">{rank.label}</span> : null}
        {rank.learnedBy === "talent" ? null : <SpellRankLevel level={rank.level} classic={rank.levelClassic} />}
        <SpellRankLearn rank={rank} />
        {rank.passive ? <span className="text-muted-foreground">{SPELLBOOK_COPY.passive}</span> : null}
        {rank.changed ? (
          <span className="rounded-full border border-dashed px-2 text-xs" data-testid="spell-rank-changed">
            {SPELLBOOK_COPY.rankChanged}
          </span>
        ) : null}
      </div>
      <SpellRankText rank={rank} />
    </li>
  );
}

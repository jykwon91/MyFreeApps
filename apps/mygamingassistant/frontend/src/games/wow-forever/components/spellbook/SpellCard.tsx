import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import SpellCardLinks from "@/games/wow-forever/components/spellbook/SpellCardLinks";
import SpellCardTags from "@/games/wow-forever/components/spellbook/SpellCardTags";
import SpellRankRow from "@/games/wow-forever/components/spellbook/SpellRankRow";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { spellFirstLevelLine } from "@mygamingassistant/api-client/wow/lib/spellbook/spellFirstLevelLine";
import { spellAnchorId } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookLinks";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

interface SpellCardProps {
  classId: WowClassId;
  spell: SpellbookSpell;
  /** The URL's `#spell-…` names this card: its ranks start open. */
  targeted: boolean;
}

/** One spell: icon, name, tags, first learn level and links; its ranks behind a disclosure when there's more than one. */
export default function SpellCard({ classId, spell, targeted }: SpellCardProps) {
  const firstLevel = spellFirstLevelLine(spell);
  const ranks = spell.ranks.length;
  return (
    <li id={spellAnchorId(spell.id)} className="scroll-mt-4 rounded-xl border bg-card p-3 space-y-2" data-testid="spell-card">
      <div className="flex gap-3">
        <GameIcon icon={fileIcon(spell.icon)} size={32} alt="" className="mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-semibold break-words">{spell.name}</h3>
          <SpellCardTags spell={spell} />
          <p className="text-sm text-muted-foreground">
            {firstLevel.isClassic ? (
              <span className="inline-flex items-center gap-1">
                {firstLevel.lead}
                <ProvenanceBadge provenance={PROVENANCE.classic} detail={SPELLBOOK_CLASSIC_DETAIL.level} />
              </span>
            ) : (
              firstLevel.lead
            )}
            {firstLevel.ranks ? ` · ${firstLevel.ranks}` : null}
          </p>
        </div>
      </div>
      {ranks === 1 ? (
        <ul>
          <SpellRankRow rank={spell.ranks[0]} />
        </ul>
      ) : (
        <details open={targeted} className="group">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium" data-testid="spell-ranks-toggle">
            <span className="group-open:hidden">{SPELLBOOK_COPY.showRanks(ranks)}</span>
            <span className="hidden group-open:inline">{SPELLBOOK_COPY.hideRanks}</span>
          </summary>
          <ul data-testid="spell-rank-list">
            {spell.ranks.map((r) => (
              <SpellRankRow key={r.spell} rank={r} />
            ))}
          </ul>
        </details>
      )}
      <SpellCardLinks classId={classId} spell={spell} />
    </li>
  );
}

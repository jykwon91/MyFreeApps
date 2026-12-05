import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

interface SpellRankLevelProps {
  level: number | null;
  classic: boolean;
}

/** "Level 20", tagged Classic data when only Classic gives it; "Level unknown" when nothing does. */
export default function SpellRankLevel({ level, classic }: SpellRankLevelProps) {
  if (level === null) return <span className="text-muted-foreground">{SPELLBOOK_COPY.levelUnknown}</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {SPELLBOOK_COPY.level(level)}
      {classic ? <ProvenanceBadge provenance={PROVENANCE.classic} detail={SPELLBOOK_CLASSIC_DETAIL.level} /> : null}
    </span>
  );
}

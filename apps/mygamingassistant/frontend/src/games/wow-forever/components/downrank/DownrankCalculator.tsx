import { useMemo } from "react";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import DownrankFormulaNote from "@/games/wow-forever/components/downrank/DownrankFormulaNote";
import DownrankInputs from "@/games/wow-forever/components/downrank/DownrankInputs";
import DownrankRankCards from "@/games/wow-forever/components/downrank/DownrankRankCards";
import DownrankRankTable from "@/games/wow-forever/components/downrank/DownrankRankTable";
import DownrankSpellHeading from "@/games/wow-forever/components/downrank/DownrankSpellHeading";
import DownrankSuggestions from "@/games/wow-forever/components/downrank/DownrankSuggestions";
import { DOWNRANK_AMOUNT_WORD } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { useDownrankSettings } from "@mygamingassistant/api-client/wow/hooks/useDownrankSettings";
import { bestRanks, downrankRows } from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";

interface DownrankCalculatorProps {
  families: readonly DownrankFamily[];
}

/** The loaded calculator: inputs, the suggested ranks, how it's worked out, then every rank. */
export default function DownrankCalculator({ families }: DownrankCalculatorProps) {
  const [settings, update, characterDefault] = useDownrankSettings(families);
  const family = families.find((f) => f.id === settings.familyId) ?? families[0];
  const rows = useMemo(() => downrankRows(family.ranks, settings), [family, settings]);
  const best = useMemo(() => bestRanks(rows), [rows]);
  const amountWord = DOWNRANK_AMOUNT_WORD[family.kind];
  return (
    <div className="space-y-4">
      <DownrankInputs families={families} family={family} settings={settings} onChange={update} />
      <UseCharacterReset state={characterDefault} />
      <DownrankSuggestions spellName={family.name} amountWord={amountWord} best={best} firstLevel={family.ranks[0].level} />
      <DownrankFormulaNote
        kind={family.kind}
        lowLevelPenalty={settings.lowLevelPenalty}
        onLowLevelPenaltyChange={(on) => update({ lowLevelPenalty: on })}
      />
      <section className="space-y-3" aria-label={DOWNRANK_COPY.ranksHeading(family.name)}>
        <DownrankSpellHeading family={family} />
        <DownrankRankTable rows={rows} best={best} amountWord={amountWord} />
        <DownrankRankCards rows={rows} best={best} amountWord={amountWord} />
      </section>
    </div>
  );
}

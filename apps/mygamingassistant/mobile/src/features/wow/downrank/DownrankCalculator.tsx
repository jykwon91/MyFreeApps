import { DOWNRANK_AMOUNT_WORD } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { useDownrankSettings } from "@mygamingassistant/api-client/wow/hooks/useDownrankSettings";
import { bestRanks, downrankRows } from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import DownrankFormulaRow from "./DownrankFormulaRow";
import DownrankInputs from "./DownrankInputs";
import DownrankRankCard from "./DownrankRankCard";
import DownrankSpellHeading from "./DownrankSpellHeading";
import DownrankSuggestions from "./DownrankSuggestions";

/** The loaded calculator: inputs, the suggested ranks, every rank, then how it's worked out. */
export default function DownrankCalculator({ families }: { families: readonly DownrankFamily[] }) {
  const { spacing } = useTheme();
  // The third value, going back to a selected character's settings, waits for the phone to have characters.
  const [settings, update] = useDownrankSettings(families);
  const family = families.find((f) => f.id === settings.familyId) ?? families[0];
  const rows = useMemo(() => downrankRows(family.ranks, settings), [family, settings]);
  const best = useMemo(() => bestRanks(rows), [rows]);
  const amountWord = DOWNRANK_AMOUNT_WORD[family.kind];
  return (
    <>
      <DownrankInputs families={families} family={family} onChange={update} settings={settings} />
      <DownrankSuggestions amountWord={amountWord} best={best} firstLevel={family.ranks[0].level} spellName={family.name} />
      <View style={{ gap: spacing.md }}>
        <DownrankSpellHeading family={family} />
        {rows.map((row) => (
          <DownrankRankCard amountWord={amountWord} best={best} key={row.rank.spell} row={row} />
        ))}
      </View>
      <DownrankFormulaRow kind={family.kind} />
    </>
  );
}

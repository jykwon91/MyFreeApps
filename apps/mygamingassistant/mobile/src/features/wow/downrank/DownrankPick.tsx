import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { macroLine } from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import type { DownrankSuggestion } from "@mygamingassistant/api-client/wow/types/downrank/downrankSuggestion";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import MacroLineActions from "../shared/MacroLineActions";
import MacroTextBox from "../shared/MacroTextBox";

interface DownrankPickProps {
  pick: DownrankSuggestion;
  spellName: string;
}

/** One suggested rank: why it, its `/cast` line, and Copy and Share. */
export default function DownrankPick({ pick, spellName }: DownrankPickProps) {
  const { colors, spacing, fontSize } = useTheme();
  const line = macroLine(spellName, pick.rank);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {pick.label}: <Text style={{ fontWeight: "600" }}>{DOWNRANK_COPY.rankNumber(pick.rank)}</Text>
      </Text>
      <MacroTextBox text={line} />
      <MacroLineActions text={line} title={DOWNRANK_COPY.macroTitle(spellName, pick.rank)} />
    </View>
  );
}

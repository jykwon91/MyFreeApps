import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { downrankSuggestions, downrankSuggestionSpeech } from "@mygamingassistant/api-client/wow/lib/downrank/downrankSuggestions";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DOWNRANK_ANNOUNCE_DELAY_MS, DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import DownrankPick from "./DownrankPick";

interface DownrankSuggestionsProps {
  spellName: string;
  amountWord: string;
  best: DownrankBest;
  /** The first rank's learn level, for "learn it at N" when no rank is learnable yet. */
  firstLevel: number;
}

/** The ranks to use, each with the line that casts it, to copy or share. */
export default function DownrankSuggestions({ spellName, amountWord, best, firstLevel }: DownrankSuggestionsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const picks = downrankSuggestions(best, amountWord);
  const speech = downrankSuggestionSpeech(spellName, picks, firstLevel);
  // Read out once the typing stops, not at every digit.
  useAnnouncement(useDebouncedValue(speech, DOWNRANK_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={DOWNRANK_TEST_IDS.suggestions}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {DOWNRANK_COPY.suggestedHeading}
      </Text>
      {picks.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{DOWNRANK_COPY.learnSpellAt(spellName, firstLevel)}</Text> : null}
      {picks.map((pick) => (
        <DownrankPick key={pick.key} pick={pick} spellName={spellName} />
      ))}
      <Text style={muted}>{DOWNRANK_COPY.macroHint}</Text>
    </View>
  );
}

import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { compareHeadline } from "@mygamingassistant/api-client/wow/lib/compare/compareHeadline";
import type { CompareResult as CompareResultValue } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";
import { useAnnouncement, useTheme } from "@platform/mobile";
import Trophy from "lucide-react-native/icons/trophy";
import type { ComponentRef, Ref } from "react";
import { Text, View } from "react-native";
import { COMPARE_ANNOUNCE_DELAY_MS, COMPARE_HEADLINE_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import CompareBreakdownLine from "./CompareBreakdownLine";
import CompareRankedRow from "./CompareRankedRow";

interface CompareResultProps {
  result: CompareResultValue;
  weightsLabel: string;
  /** What the pinned bar scrolls to. */
  resultRef: Ref<ComponentRef<typeof View>>;
}

/** Which item is the better pick and why, the items ranked, and a block per stat showing what each has of it. */
export default function CompareResult({ result, weightsLabel, resultRef }: CompareResultProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  const headline = result.ready ? compareHeadline(result) : "";
  // Said once the winner has stayed the same for a moment, not on every digit typed.
  useAnnouncement(headline, "polite", { delayMs: COMPARE_ANNOUNCE_DELAY_MS, onChangeOnly: true });
  const card = { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };

  if (!result.ready) {
    return (
      <View collapsable={false} ref={resultRef} style={{ ...card, borderStyle: "dashed" }} testID={COMPARE_TEST_IDS.result}>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{COMPARE_COPY.resultEmpty}</Text>
      </View>
    );
  }

  return (
    <View collapsable={false} ref={resultRef} style={card} testID={COMPARE_TEST_IDS.result}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <Trophy color={colors.primary} size={COMPARE_HEADLINE_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {headline}
          </Text>
          {result.why.map((line) => (
            <Text key={line} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {line}
            </Text>
          ))}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{COMPARE_COPY.weightsLine(weightsLabel)}</Text>
        </View>
      </View>
      {result.warnings.map((warning) => (
        <Text key={warning} style={{ fontSize: fontSize.md, color: tones.warning }}>
          {warning}
        </Text>
      ))}
      {result.notes.map((note) => (
        <Text key={note} style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {note}
        </Text>
      ))}
      <View style={{ gap: spacing.md }}>
        {result.ranked.map((entry, index) => (
          <CompareRankedRow entry={entry} key={entry.item.id} rank={index + 1} />
        ))}
      </View>
      <View style={{ gap: spacing.md }} testID={COMPARE_TEST_IDS.breakdown}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {COMPARE_COPY.breakdownCaption}
        </Text>
        {result.breakdown.map((line) => (
          <CompareBreakdownLine key={line.key} line={line} ranked={result.ranked} />
        ))}
      </View>
    </View>
  );
}

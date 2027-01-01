import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { useStillWorking } from "@mygamingassistant/api-client/wow/hooks/ask/useStillWorking";
import { askPhaseLine } from "@mygamingassistant/api-client/wow/lib/ask/askPhaseLine";
import type { AskPhase } from "@mygamingassistant/api-client/wow/types/ask/askPhase";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";

interface AskProgressProps {
  phase: AskPhase;
  steps: readonly string[];
  busySince: number | null;
  onCancel: () => void;
}

/** What the answer being worked on is doing right now, "Still working…" when it's slow, and Cancel, which puts the question back in the box. */
export default function AskProgress({ phase, steps, busySince, onCancel }: AskProgressProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const late = useStillWorking(busySince);
  const current = askPhaseLine(phase, steps);
  // The phase is read out as it changes; the step lines are for the eye, as one every few seconds would talk over the screen reader.
  useAnnouncement(late ? ASK_COPY.stillWorking : (current ?? undefined), "polite", { onChangeOnly: true });
  const text = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted }} testID={ASK_TEST_IDS.progress}>
      {steps.map((step, i) => (
        <Text key={`${i}-${step}`} style={text}>
          {step}
        </Text>
      ))}
      {current ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <ActivityIndicator color={colors.mutedForeground} size="small" />
          <Text style={[text, { flexShrink: 1 }]}>{current}</Text>
        </View>
      ) : null}
      {late ? <Text style={text}>{ASK_COPY.stillWorking}</Text> : null}
      <LoadingButton onPress={onCancel} testID={ASK_TEST_IDS.cancel} variant="secondary">
        {ASK_COPY.cancel}
      </LoadingButton>
    </View>
  );
}

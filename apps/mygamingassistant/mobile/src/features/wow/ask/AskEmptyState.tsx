import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_EXAMPLES } from "@mygamingassistant/api-client/wow/data/ask/askExamples";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";

interface AskEmptyStateProps {
  onPick: (question: string) => void;
  disabled: boolean;
}

/** A new chat: what Ask is for, and example questions that send on a tap. */
export default function AskEmptyState({ onPick, disabled }: AskEmptyStateProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }} testID={ASK_TEST_IDS.empty}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {ASK_COPY.emptyHeading}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ASK_COPY.emptyBody}</Text>
      {ASK_EXAMPLES.map((example) => (
        <LoadingButton disabled={disabled} key={example} onPress={() => onPick(example)} testID={ASK_TEST_IDS.example} variant="secondary">
          {example}
        </LoadingButton>
      ))}
    </View>
  );
}

import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_LAYOUT, ASK_TEST_IDS } from "../../../constants/wowAsk";

/** A question the player asked, as text only. It is a heading on purpose: a screen reader steps from question to question through the thread. */
export default function UserBubble({ question }: { question: string }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Text
        accessibilityLabel={`${ASK_COPY.you}: ${question}`}
        accessibilityRole="header"
        selectable
        style={{ maxWidth: ASK_LAYOUT.bubbleMaxWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, overflow: "hidden", fontSize: fontSize.md, color: colors.primaryForeground, backgroundColor: colors.primary }}
        testID={ASK_TEST_IDS.question}
      >
        {question}
      </Text>
    </View>
  );
}

import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { PendingIdea } from "@mygamingassistant/api-client/wow/types/featureRequests/pendingIdea";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import BulletLine from "../shared/BulletLine";

interface PendingIdeasProps {
  ideas: readonly PendingIdea[];
}

/** "Your ideas waiting for review": titles only, from this phone's own list. Hidden when there are none. */
export default function PendingIdeas({ ideas }: PendingIdeasProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (ideas.length === 0) return null;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={SUGGEST_TEST_IDS.pending}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {SUGGEST_UI.pendingHeading}
      </Text>
      {ideas.map((idea) => (
        <BulletLine isMuted key={idea.id} size="sm" text={idea.title} />
      ))}
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{SUGGEST_UI.pendingNote}</Text>
    </View>
  );
}

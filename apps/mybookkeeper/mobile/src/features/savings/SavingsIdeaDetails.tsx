import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import type { SavingsIdea } from "@mybookkeeper/api-client/types/savings/savings-idea";
import { formatSavingsTime } from "@mybookkeeper/api-client/utils/savingsFormat";
import { InAppLink, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { SAVINGS_CATEGORY_ROUTES } from "../../constants/savings";
import SavingsCardTerms from "./SavingsCardTerms";
import SavingsIdeaActions from "./SavingsIdeaActions";
import SavingsSourceLink from "./SavingsSourceLink";

interface SavingsIdeaDetailsProps {
  idea: SavingsIdea;
  canWrite: boolean;
}

/** An idea opened up: why it fits, the steps, card terms, where to act in the app, the sources, and Done or Dismiss. */
export default function SavingsIdeaDetails({ idea, canWrite }: SavingsIdeaDetailsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const appScreen = SAVINGS_CATEGORY_ROUTES[idea.category];
  const heading = { color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" } as const;
  const body = { color: colors.mutedForeground, fontSize: fontSize.sm } as const;

  return (
    <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }} testID={`savings-idea-${idea.id}-details`}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={heading}>{MSG.whyItFits}</Text>
        <Text style={body}>{idea.why_it_fits}</Text>
      </View>
      {idea.steps.length > 0 ? (
        <View style={{ gap: spacing.xs }} testID="savings-idea-steps">
          <Text accessibilityRole="header" style={heading}>{MSG.steps}</Text>
          {idea.steps.map((step, index) => (
            <Text key={`${index}-${step}`} style={body}>{`${index + 1}. ${step}`}</Text>
          ))}
        </View>
      ) : null}
      {idea.card_details !== null ? <SavingsCardTerms details={idea.card_details} /> : null}
      {appScreen ? <InAppLink label={appScreen.label} onPress={() => router.push(appScreen.href)} /> : null}
      {idea.source_urls.length > 0 ? (
        <View style={{ gap: spacing.xs }} testID="savings-idea-sources">
          <Text accessibilityRole="header" style={heading}>{MSG.sources}</Text>
          {idea.source_urls.map((url) => (
            <SavingsSourceLink key={url} url={url} />
          ))}
        </View>
      ) : null}
      {canWrite ? <SavingsIdeaActions ideaId={idea.id} /> : null}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MSG.lastChecked(formatSavingsTime(idea.last_confirmed_at))}</Text>
    </View>
  );
}

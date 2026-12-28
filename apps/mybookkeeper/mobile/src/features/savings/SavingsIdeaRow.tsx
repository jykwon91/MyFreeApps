import { SAVINGS_CATEGORY_LABELS, SAVINGS_EFFORT_LABELS, SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import type { SavingsIdea } from "@mybookkeeper/api-client/types/savings/savings-idea";
import { formatSavingsDate, formatSavingsRange } from "@mybookkeeper/api-client/utils/savingsFormat";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";
import FitMoneyRange from "../money/FitMoneyRange";
import SavingsIdeaDetails from "./SavingsIdeaDetails";
import { spokenSavingsRange } from "./savingsSpeech";

interface SavingsIdeaRowProps {
  idea: SavingsIdea;
  canWrite: boolean;
}

/** One idea: its title, yearly saving, category and effort; tapping it opens the details. Its open state is its own, so another idea's isn't touched. */
export default function SavingsIdeaRow({ idea, canWrite }: SavingsIdeaRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const ends = idea.expires_on === null ? null : formatSavingsDate(idea.expires_on);
  const spoken = [
    idea.title,
    spokenSavingsRange(idea.savings_low_cents, idea.savings_high_cents),
    SAVINGS_CATEGORY_LABELS[idea.category],
    SAVINGS_EFFORT_LABELS[idea.effort],
    ends === null ? null : MESSAGES.expiresSpoken(ends),
  ]
    .filter((part) => part !== null)
    .join(", ");

  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }} testID={`savings-idea-${idea.id}`}>
      <Pressable
        accessibilityHint={MESSAGES.detailsHint}
        accessibilityLabel={spoken}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((was) => !was)}
        style={{ gap: spacing.sm, minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
        testID={`savings-idea-${idea.id}-toggle`}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: spacing.md }}>
            <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize.md, fontWeight: "500" }}>{idea.title}</Text>
            <FitMoneyRange style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID={`savings-idea-${idea.id}-amount`}>
              {formatSavingsRange(idea.savings_low_cents, idea.savings_high_cents)}
            </FitMoneyRange>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Chip label={SAVINGS_CATEGORY_LABELS[idea.category]} tone="info" />
            <Chip label={SAVINGS_EFFORT_LABELS[idea.effort]} />
            {ends === null ? null : <Chip label={MSG.expires(ends)} tone="warning" />}
          </View>
        </View>
      </Pressable>
      {isOpen ? <SavingsIdeaDetails canWrite={canWrite} idea={idea} /> : null}
    </View>
  );
}

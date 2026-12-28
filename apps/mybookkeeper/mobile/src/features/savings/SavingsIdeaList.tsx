import type { SavingsCategory } from "@mybookkeeper/api-client/types/savings/savings-category";
import type { SavingsIdea } from "@mybookkeeper/api-client/types/savings/savings-idea";
import { ideasInSavingsCategory, presentSavingsCategories } from "@mybookkeeper/api-client/utils/savingsView";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";
import SavingsCategoryChips from "./SavingsCategoryChips";
import SavingsIdeaRow from "./SavingsIdeaRow";

interface SavingsIdeaListProps {
  ideas: readonly SavingsIdea[];
  canWrite: boolean;
}

/** Chips for the categories that have ideas, then the ideas, biggest saving first (the server's order). A chosen category whose last idea was just finished or dismissed falls back to all, so the list is never empty here. */
export default function SavingsIdeaList({ ideas, canWrite }: SavingsIdeaListProps) {
  const { spacing } = useTheme();
  const [chosen, setChosen] = useState<SavingsCategory | null>(null);
  const categories = presentSavingsCategories(ideas);
  const category = chosen !== null && categories.includes(chosen) ? chosen : null;
  const shown = ideasInSavingsCategory(ideas, category);

  return (
    <View accessibilityLabel={MESSAGES.ideaSection} style={{ gap: spacing.md }} testID="savings-ideas">
      <SavingsCategoryChips categories={categories} onChange={setChosen} value={category} />
      {shown.map((idea) => (
        <SavingsIdeaRow canWrite={canWrite} idea={idea} key={idea.id} />
      ))}
    </View>
  );
}

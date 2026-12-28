import type { SavingsCategory } from "@mybookkeeper/api-client/types/savings/savings-category";
import type { SavingsIdea } from "@mybookkeeper/api-client/types/savings/savings-idea";
import { ideasInSavingsCategory, presentSavingsCategories } from "@mybookkeeper/api-client/utils/savingsView";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import SavingsCategoryChips from "./SavingsCategoryChips";
import SavingsIdeaRow from "./SavingsIdeaRow";

interface SavingsIdeaListProps {
  ideas: readonly SavingsIdea[];
  canWrite: boolean;
}

/** Chips for the categories that have ideas, then the ideas, biggest saving first (the server's order). A chosen category whose last idea was just finished or dismissed falls back to all, and the choice is forgotten, so a later idea in that category doesn't quietly narrow the list again. */
export default function SavingsIdeaList({ ideas, canWrite }: SavingsIdeaListProps) {
  const { spacing } = useTheme();
  const [chosen, setChosen] = useState<SavingsCategory | null>(null);
  const categories = presentSavingsCategories(ideas);
  if (chosen !== null && !categories.includes(chosen)) setChosen(null);
  const category = chosen !== null && categories.includes(chosen) ? chosen : null;
  const shown = ideasInSavingsCategory(ideas, category);

  return (
    <View style={{ gap: spacing.md }} testID="savings-ideas">
      <SavingsCategoryChips categories={categories} onChange={setChosen} value={category} />
      {shown.map((idea) => (
        <SavingsIdeaRow canWrite={canWrite} idea={idea} key={idea.id} />
      ))}
    </View>
  );
}

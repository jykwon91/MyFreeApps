import type { ReactNode } from "react";
import { CHARACTER_MESSAGES } from "../../../../constants/wowCharacter";
import FoldingSection from "../../shared/FoldingSection";

interface CharacterSectionProps {
  testID: string;
  title: string;
  /** What the section says while shut: it reads aloud with the title, so a shut section is still useful. */
  summary: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** One part of the sheet that folds open and shut. What is inside is made, and loads what it needs, only once it is open. */
export default function CharacterSection({ testID, title, summary, defaultOpen = false, children }: CharacterSectionProps) {
  return (
    <FoldingSection actionLabel={CHARACTER_MESSAGES.sectionLabel(title, summary)} defaultOpen={defaultOpen} summary={summary} testID={testID} title={title}>
      {children}
    </FoldingSection>
  );
}

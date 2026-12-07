import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE, CHARACTER_MESSAGES } from "../../../../constants/wowCharacter";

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
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={CHARACTER_MESSAGES.sectionLabel(title, summary)}
        below={
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={`${testID}-summary`}>
            {summary}
          </Text>
        }
        isOpen={isOpen}
        onToggle={() => setIsOpen(!isOpen)}
        style={{ padding: spacing.md }}
        title={title}
        titleSize="lg"
      />
      {isOpen ? <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>{children}</View> : null}
    </View>
  );
}

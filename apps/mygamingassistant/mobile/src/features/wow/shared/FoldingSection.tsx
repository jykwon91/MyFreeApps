import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";

interface FoldingSectionProps {
  testID: string;
  title: string;
  /** What the section says while shut: it reads aloud with the title, so a shut section is still useful. */
  summary: string;
  /** What the open/close control reads ("Bosses, 8 of them"). */
  actionLabel: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** One boxed part of a screen that folds open and shut. What is inside is made only once it is open. */
export default function FoldingSection({ testID, title, summary, actionLabel, defaultOpen = false, children }: FoldingSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={actionLabel}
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

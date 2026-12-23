import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";

interface FoldingSectionBaseProps {
  testID: string;
  title: string;
  /** What the section says while shut: it reads aloud with the title, so a shut section is still useful. */
  summary: string;
  /** What the open/close control reads ("Bosses, 8 of them"). */
  actionLabel: string;
  children: ReactNode;
  /** The section's box, for scrolling it to the top of its list when it opens. */
  containerRef?: Ref<ComponentRef<typeof View>>;
}

/** The section keeps its own open state, starting as `defaultOpen` says. */
interface UncontrolledFoldingProps extends FoldingSectionBaseProps {
  defaultOpen?: boolean;
  isOpen?: never;
  onToggle?: never;
}

/** The screen keeps the open state, so it can open one section from elsewhere and shut the rest; `onToggle` gets the state the tap asks for. */
interface ControlledFoldingProps extends FoldingSectionBaseProps {
  defaultOpen?: never;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
}

type FoldingSectionProps = UncontrolledFoldingProps | ControlledFoldingProps;

/** One boxed part of a screen that folds open and shut. What is inside is made only once it is open. */
export default function FoldingSection({ testID, title, summary, actionLabel, defaultOpen = false, isOpen: controlledOpen, onToggle, children, containerRef }: FoldingSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? ownOpen;
  const toggle = () => (onToggle ? onToggle(!isOpen) : setOwnOpen(!isOpen));
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View ref={containerRef} style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={actionLabel}
        below={
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={`${testID}-summary`}>
            {summary}
          </Text>
        }
        isOpen={isOpen}
        onToggle={toggle}
        style={{ padding: spacing.md }}
        title={title}
        titleSize="lg"
      />
      {isOpen ? <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>{children}</View> : null}
    </View>
  );
}

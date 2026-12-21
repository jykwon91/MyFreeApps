import { useTheme } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import TextLink from "../shared/TextLink";

interface FarmDisclosureProps {
  /** What the control says, shut or open. */
  label: string;
  /** Starts open. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A line that opens what is under it in place and shuts it again; what is under it is made only once it is open. */
export default function FarmDisclosure({ label, defaultOpen = false, children }: FarmDisclosureProps) {
  const { spacing } = useTheme();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <View style={{ gap: spacing.xs }}>
      <TextLink isExpanded={isOpen} label={label} onPress={() => setIsOpen(!isOpen)} />
      {isOpen ? children : null}
    </View>
  );
}

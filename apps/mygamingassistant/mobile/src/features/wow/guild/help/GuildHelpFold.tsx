import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";
import TextLink from "../../shared/TextLink";
import { useHelpFold } from "./helpOpenContext";

interface GuildHelpFoldProps {
  /** Says what opens, shut or open. */
  label: string;
  /** Names the fold in the list's open set. */
  foldKey: string;
  children: ReactNode;
}

/** A line that opens what is under it in place; whether it is open lives in the list, so scrolling it out of the window doesn't shut it. */
export default function GuildHelpFold({ label, foldKey, children }: GuildHelpFoldProps) {
  const { spacing } = useTheme();
  const [isOpen, toggle] = useHelpFold(foldKey);
  return (
    <View style={{ gap: spacing.xs }}>
      <TextLink isExpanded={isOpen} label={label} onPress={toggle} />
      {isOpen ? children : null}
    </View>
  );
}

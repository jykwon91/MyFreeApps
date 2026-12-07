import { KeyboardAwareScroll, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import type { ScrollViewProps } from "react-native";
import { WOW_FIELD_CLEARANCE } from "../../../constants/wowForm";
import WowScreenFooter from "./WowScreenFooter";

interface WowFormScrollProps {
  testID: string;
  /** False for a list kept out of sight, which then leaves a tap on the status bar to the one showing. */
  isShown?: boolean;
  /** Pull to refresh, for a screen whose answer can change. */
  refreshControl?: ScrollViewProps["refreshControl"];
  children: ReactNode;
}

/** A WoW screen with fields to type in: it keeps the one being typed in above the keyboard, and ends with the footer. */
export default function WowFormScroll({ testID, children, isShown = true, refreshControl }: WowFormScrollProps) {
  const { colors, spacing } = useTheme();
  return (
    <KeyboardAwareScroll
      bottomOffset={WOW_FIELD_CLEARANCE}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      keyboardDismissMode="on-drag"
      refreshControl={refreshControl}
      scrollsToTop={isShown}
      style={{ backgroundColor: colors.background }}
      testID={testID}
    >
      {children}
      <WowScreenFooter />
    </KeyboardAwareScroll>
  );
}

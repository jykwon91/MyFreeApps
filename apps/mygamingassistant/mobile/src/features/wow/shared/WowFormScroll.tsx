import { KeyboardAwareScroll, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { WOW_FIELD_CLEARANCE } from "../../../constants/wowForm";
import WowScreenFooter from "./WowScreenFooter";

interface WowFormScrollProps {
  testID: string;
  children: ReactNode;
}

/** A WoW screen with fields to type in: it keeps the one being typed in above the keyboard, and ends with the footer. */
export default function WowFormScroll({ testID, children }: WowFormScrollProps) {
  const { colors, spacing } = useTheme();
  return (
    <KeyboardAwareScroll
      bottomOffset={WOW_FIELD_CLEARANCE}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: colors.background }}
      testID={testID}
    >
      {children}
      <WowScreenFooter />
    </KeyboardAwareScroll>
  );
}

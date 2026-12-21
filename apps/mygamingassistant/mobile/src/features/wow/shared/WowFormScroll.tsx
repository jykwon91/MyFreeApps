import { KeyboardAwareScroll, type KeyboardAwareScrollRef, ScrollWithPinnedBar, useTheme } from "@platform/mobile";
import { useCallback, useRef, type ComponentRef, type ReactNode } from "react";
import { View, type ScrollViewProps } from "react-native";
import { WOW_FIELD_CLEARANCE } from "../../../constants/wowForm";
import { scrollIntoView } from "../../../utils/scrollIntoView";
import { ScrollBackContext } from "./ScrollBackContext";
import WowScreenFooter from "./WowScreenFooter";

interface WowFormScrollProps {
  testID: string;
  /** False for a list kept out of sight, which then leaves a tap on the status bar to the one showing. */
  isShown?: boolean;
  /** Pull to refresh, for a screen whose answer can change. */
  refreshControl?: ScrollViewProps["refreshControl"];
  /** A PinnedBar under the scroll, riding on the keyboard. It can bring a part of the screen into view with ScrollBackContext. */
  bar?: ReactNode;
  children: ReactNode;
}

/** A WoW screen with fields to type in: it keeps the one being typed in above the keyboard, and ends with the footer. */
export default function WowFormScroll({ testID, children, isShown = true, refreshControl, bar }: WowFormScrollProps) {
  const { colors, spacing } = useTheme();
  const scrollRef = useRef<KeyboardAwareScrollRef>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const scrollBack = useCallback((target: ComponentRef<typeof View>) => {
    if (scrollRef.current && contentRef.current) scrollIntoView(scrollRef.current, contentRef.current, target);
  }, []);
  const scrollProps = {
    bottomOffset: WOW_FIELD_CLEARANCE,
    contentContainerStyle: { padding: spacing.lg },
    keyboardDismissMode: "on-drag",
    ref: scrollRef,
    refreshControl,
    scrollsToTop: isShown,
    style: { backgroundColor: colors.background },
    testID,
  } as const;
  const content = (
    <View collapsable={false} ref={contentRef} style={{ gap: spacing.lg }}>
      {children}
      <WowScreenFooter />
    </View>
  );
  return (
    <ScrollBackContext.Provider value={scrollBack}>
      {bar ? (
        <ScrollWithPinnedBar {...scrollProps} bar={bar}>
          {content}
        </ScrollWithPinnedBar>
      ) : (
        <KeyboardAwareScroll {...scrollProps}>{content}</KeyboardAwareScroll>
      )}
    </ScrollBackContext.Provider>
  );
}

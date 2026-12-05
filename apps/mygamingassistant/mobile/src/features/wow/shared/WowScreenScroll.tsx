import { useTheme } from "@platform/mobile";
import { useCallback, useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { scrollIntoView } from "../../../utils/scrollIntoView";
import { ScrollBackContext } from "./ScrollBackContext";
import WowScreenFooter from "./WowScreenFooter";

interface WowScreenScrollProps {
  testID: string;
  children: ReactNode;
}

/** A scrolling WoW screen: its sections, then the footer every WoW screen ends with. */
export default function WowScreenScroll({ testID, children }: WowScreenScrollProps) {
  const { colors, spacing } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const scrollBack = useCallback((target: ComponentRef<typeof View>) => {
    if (scrollRef.current && contentRef.current) scrollIntoView(scrollRef.current, contentRef.current, target);
  }, []);
  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg }}
      // With a keyboard up: dragging puts it away, and the first tap on a button counts.
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ref={scrollRef}
      style={{ backgroundColor: colors.background }}
      testID={testID}
    >
      <ScrollBackContext.Provider value={scrollBack}>
        <View collapsable={false} ref={contentRef} style={{ gap: spacing.lg }}>
          {children}
          <WowScreenFooter />
        </View>
      </ScrollBackContext.Provider>
    </ScrollView>
  );
}

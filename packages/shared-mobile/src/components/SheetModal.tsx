import { BottomTabBarHeightContext } from "expo-router/js-tabs";
import { useEffect, useRef } from "react";
import { Modal, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SHEET_MODAL_ROOT_TEST_ID } from "../constants/sheetModal";
import { useMotion } from "../hooks/useMotion";
import { useTheme } from "../theme/useTheme";
import type { SheetModalProps } from "../types/SheetModalProps";

/**
 * The page sheet every sheet opens in: it slides up, or appears at once when Reduce Motion is on. Back, the system's
 * dismiss and the screen reader's escape gesture all close it the one way, through onRequestClose.
 * Android has no page sheet: the Modal fills the screen edge to edge, so the sheet starts below the status bar.
 * An iOS page sheet already starts below it.
 * A sheet covers the tab bar, so it clears the tab bar's context: a screen's tab bar no longer pads for the
 * navigation bar under the sheet, and its scroll views do (useNavigationBarInset).
 */
export default function SheetModal({ isOpen, onRequestClose, onClosed, testID, children }: SheetModalProps) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { sheetAnimation } = useMotion();
  const wasOpen = useRef(isOpen);

  // Only iOS tells a Modal it has finished closing. Android has nothing to wait for.
  useEffect(() => {
    if (Platform.OS !== "ios" && wasOpen.current && !isOpen) onClosed?.();
    wasOpen.current = isOpen;
  }, [isOpen, onClosed]);

  return (
    <Modal
      animationType={sheetAnimation}
      onDismiss={Platform.OS === "ios" ? onClosed : undefined}
      onRequestClose={onRequestClose}
      presentationStyle="pageSheet"
      testID={testID}
      visible={isOpen}
    >
      <View onAccessibilityEscape={onRequestClose} style={{ flex: 1, backgroundColor: colors.background, paddingTop: Platform.OS === "android" ? top : 0 }} testID={SHEET_MODAL_ROOT_TEST_ID}>
        <BottomTabBarHeightContext.Provider value={undefined}>{children}</BottomTabBarHeightContext.Provider>
      </View>
    </Modal>
  );
}

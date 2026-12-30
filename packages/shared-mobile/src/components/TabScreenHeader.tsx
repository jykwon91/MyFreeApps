import { getHeaderTitle } from "expo-router/react-navigation";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_HEADER_MIN_HEIGHT, TAB_HEADER_TITLE_SIZE } from "../constants/tabScreenHeader";
import { useLargeText } from "../hooks/useLargeText";
import { useTheme } from "../theme/useTheme";
import type { TabScreenHeaderProps } from "../types/TabScreenHeaderProps";

const CENTRED = Platform.OS === "ios";

/**
 * The header of a Tabs screen. The stock one is a fixed height, so at a large text size its one-line title is cut
 * off and runs under the buttons beside it. This one only has a minimum height: at the default text size it is
 * laid out as the stock header is (title centred on iOS, at the start on Android, buttons at the end), and at a
 * large text size the title takes its own lines and the buttons wrap below it.
 */
export default function TabScreenHeader({ options, route }: TabScreenHeaderProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const largeText = useLargeText();
  const title = getHeaderTitle(options, route.name);
  const left = options.headerLeft?.({ tintColor: colors.foreground, canGoBack: false });
  const right = options.headerRight?.({ tintColor: colors.foreground, canGoBack: false });

  const titleText = (
    <Text
      accessibilityRole="header"
      allowFontScaling={options.headerTitleAllowFontScaling}
      style={{
        color: colors.foreground,
        fontSize: TAB_HEADER_TITLE_SIZE,
        fontWeight: Platform.OS === "ios" ? "600" : "500",
        flexShrink: 1,
      }}
    >
      {title}
    </Text>
  );

  return (
    <View
      style={[
        styles.frame,
        { backgroundColor: colors.card, borderBottomColor: colors.border, paddingTop: insets.top },
      ]}
    >
      {largeText ? (
        <View style={{ minHeight: TAB_HEADER_MIN_HEIGHT, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <View style={styles.row}>
            {left}
            {titleText}
          </View>
          {right ? <View style={styles.wrapRow}>{right}</View> : null}
        </View>
      ) : (
        <View style={[styles.row, { minHeight: TAB_HEADER_MIN_HEIGHT, paddingHorizontal: spacing.md }]}>
          <View style={[styles.slot, CENTRED && styles.slotGrow]}>{left}</View>
          <View style={{ flexShrink: 1 }}>{titleText}</View>
          <View style={[styles.slot, styles.slotEnd, styles.slotGrow]}>{right}</View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: Platform.select({
    ios: { borderBottomWidth: StyleSheet.hairlineWidth },
    default: { elevation: 4 },
  }),
  row: { flexDirection: "row", alignItems: "center" },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  slot: { flexDirection: "row", alignItems: "center" },
  slotEnd: { justifyContent: "flex-end" },
  slotGrow: { flexGrow: 1, flexBasis: 0 },
});

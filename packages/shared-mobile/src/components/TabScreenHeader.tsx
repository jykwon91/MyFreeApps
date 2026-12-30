import { getDefaultHeaderHeight, getHeaderTitle } from "expo-router/react-navigation";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ClampedText from "./ClampedText";
import {
  TAB_HEADER_ANDROID_ELEVATION,
  TAB_HEADER_TITLE_MARGIN,
  TAB_HEADER_TITLE_SIZE,
  TAB_HEADER_WIDE_FRAME_INSET,
  TAB_HEADER_WIDE_FRAME_WIDTH,
} from "../constants/tabScreenHeader";
import { useLargeText } from "../hooks/useLargeText";
import { useTheme } from "../theme/useTheme";
import type { TabScreenHeaderProps } from "../types/TabScreenHeaderProps";

/**
 * The header of a Tabs screen. The stock one is a fixed height, so at a large text size its one-line title is cut
 * off and runs under the buttons beside it. This one only has a minimum height, the stock header's (also on iPhones
 * with a Dynamic Island): at the default text size it is laid out as the stock header is (one-line title centred on
 * iOS, at the start on Android, buttons at the end), and at a large text size the title takes its own lines and the
 * buttons wrap below it.
 *
 * It reads only `title`, a string `headerTitle`, `headerTitleAllowFontScaling`, `headerLeft` and `headerRight`; the
 * colours come from the theme. Every other header option is ignored: `headerStyle`, `headerTintColor`, a function
 * `headerTitle`, `headerTitleAlign`, `headerTitleStyle`, `headerBackground`, `headerTransparent`,
 * `headerShadowVisible`, `headerStatusBarHeight` and `headerSearchBarOptions`. A screen that needs one of them
 * sets its own `header`.
 */
export default function TabScreenHeader({ options, route }: TabScreenHeaderProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const frame = useWindowDimensions();
  const largeText = useLargeText();
  const ios = Platform.OS === "ios";
  const title = getHeaderTitle(options, route.name);
  const left = options.headerLeft?.({ tintColor: colors.foreground, canGoBack: false });
  const right = options.headerRight?.({ tintColor: colors.foreground, canGoBack: false });

  const titleText = (
    <ClampedText
      accessibilityRole="header"
      allowFontScaling={options.headerTitleAllowFontScaling}
      numberOfLines={1}
      style={{
        color: colors.foreground,
        fontSize: ios ? TAB_HEADER_TITLE_SIZE.ios : TAB_HEADER_TITLE_SIZE.android,
        fontWeight: ios ? "600" : "500",
        flexShrink: 1,
      }}
    >
      {title}
    </ClampedText>
  );

  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderBottomColor: colors.border,
          minHeight: getDefaultHeaderHeight(frame, false, insets.top),
          paddingTop: insets.top,
          ...(ios ? { borderBottomWidth: StyleSheet.hairlineWidth } : { elevation: TAB_HEADER_ANDROID_ELEVATION }),
        },
      ]}
    >
      {largeText ? (
        <View style={{ paddingHorizontal: TAB_HEADER_TITLE_MARGIN, paddingVertical: spacing.sm }}>
          <View style={styles.row}>
            {left}
            {titleText}
          </View>
          {right ? <View style={styles.wrapRow}>{right}</View> : null}
        </View>
      ) : (
        <View style={[styles.content, ios && frame.width >= TAB_HEADER_WIDE_FRAME_WIDTH && { marginHorizontal: TAB_HEADER_WIDE_FRAME_INSET }]}>
          <View style={[styles.slot, { marginStart: insets.left }, ios && styles.slotGrow]}>{left}</View>
          <View style={{ flexShrink: 1, marginHorizontal: TAB_HEADER_TITLE_MARGIN }}>{titleText}</View>
          <View style={[styles.slot, styles.slotEnd, styles.slotGrow, { marginEnd: insets.right }]}>{right}</View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, flexDirection: "row", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center" },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  slot: { flexDirection: "row", alignItems: "center" },
  slotEnd: { justifyContent: "flex-end" },
  slotGrow: { flexGrow: 1, flexBasis: 0 },
});

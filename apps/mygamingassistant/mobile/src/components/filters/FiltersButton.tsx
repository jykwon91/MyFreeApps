import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ListFilter from "lucide-react-native/icons/list-filter";
import { Platform, Pressable, Text, View } from "react-native";
import { FILTER_MESSAGES, FILTERS_ICON_SIZE } from "../../constants/filters";

interface FiltersButtonProps {
  count: number;
  onPress: () => void;
  /** It sits in the navigation bar, where iOS already draws the button's shape. */
  isHeaderButton?: boolean;
}

/** The button for the filters sheet, with how many of its filters are on. */
export default function FiltersButton({ count, onPress, isHeaderButton = false }: FiltersButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const hasOutline = !(isHeaderButton && Platform.OS === "ios");
  const label = count > 0 ? `${FILTER_MESSAGES.filters} (${count})` : FILTER_MESSAGES.filters;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderWidth: hasOutline ? 1 : 0,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="filters-icon">
        <ListFilter color={colors.foreground} size={FILTERS_ICON_SIZE} />
      </View>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

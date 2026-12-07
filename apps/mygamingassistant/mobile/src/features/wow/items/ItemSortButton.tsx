import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ArrowUpDown from "lucide-react-native/icons/arrow-up-down";
import { Pressable, Text, View } from "react-native";
import { FILTERS_ICON_SIZE } from "../../../constants/filters";
import { ITEM_MESSAGES } from "../../../constants/wowItems";

interface ItemSortButtonProps {
  /** The order in use, in words. */
  current: string;
  onPress: () => void;
}

/** The button for the sort sheet. Its label names the order in use for a screen reader. */
export default function ItemSortButton({ current, onPress }: ItemSortButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={`${ITEM_MESSAGES.sort}: ${current}`}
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
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ArrowUpDown color={colors.foreground} size={FILTERS_ICON_SIZE} />
      </View>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground, fontWeight: "600" }}>{ITEM_MESSAGES.sort}</Text>
    </Pressable>
  );
}

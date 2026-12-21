import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { describeClientItem } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import { COMPARE_ROW_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GameIcon from "../shared/GameIcon";

interface CompareSearchRowProps {
  item: ClientItem;
  /** Null until the icon map has loaded (or if it can't): the frame shows empty meanwhile. */
  icons: WowIconFile | null;
  /** Another result looks the same, so the item id tells them apart. */
  showId: boolean;
  onPick: (item: ClientItem) => void;
}

/** One match of the item search: icon, name in its quality colour, and the slot, levels and top stats. A tap picks it. */
function CompareSearchRow({ item, icons, showId, onPick }: CompareSearchRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const description = describeClientItem(item);
  const idText = showId ? COMPARE_COPY.itemIdTag(item.id) : "";
  return (
    <Pressable
      accessibilityLabel={[item.name, QUALITY_LABELS[item.quality], idText, description].filter(Boolean).join(", ")}
      accessibilityRole="button"
      onPress={() => onPick(item)}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
      testID={COMPARE_TEST_IDS.searchRow}
    >
      <GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={COMPARE_ROW_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColors[item.quality] }}>
          {item.name}
          <Text style={{ fontSize: fontSize.sm, fontWeight: "400", color: colors.mutedForeground }}>{` ${COMPARE_COPY.qualityTag(QUALITY_LABELS[item.quality])}${idText ? ` ${idText}` : ""}`}</Text>
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{description}</Text>
      </View>
    </Pressable>
  );
}

export default memo(CompareSearchRow);

import { ITEM_CHANGE_LABELS } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { itemLevelParts, itemLevelText, itemSlotText } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemMetaText";
import { itemPageHref } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageHref";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { ITEM_CHANGE } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemChangeKind";
import type { ItemIndexEntry } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemIndexEntry";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { ITEM_ROW_ICON_SIZE, ITEM_ROW_NAME_LINES, ITEMS_TEST_IDS } from "../../../constants/wowItems";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GameIcon from "../shared/GameIcon";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

interface ItemRowProps {
  item: ItemIndexEntry;
  /** Null until the icon map has loaded (or if it can't): the frame shows empty meanwhile. */
  icons: WowIconFile | null;
}

/** One item in the list: icon, name in its quality colour, slot and levels, and its Forever mark. A tap opens the item's page. */
function ItemRow({ item, icons }: ItemRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const meta = `${itemSlotText(item)} · ${itemLevelText(item)}`;
  const mark = item.change === ITEM_CHANGE.none ? null : ITEM_CHANGE_LABELS[item.change];
  const spoken = [item.name, QUALITY_LABELS[item.quality], itemSlotText(item), ...itemLevelParts(item), mark].filter(Boolean).join(", ");
  return (
    <WowLink href={itemPageHref(item.id)}>
      {(open) => (
        <View testID={ITEMS_TEST_IDS.row}>
          <LinkRow
            isRuled
            label={spoken}
            leading={<GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={ITEM_ROW_ICON_SIZE} />}
            onPress={open}
          >
            <Text numberOfLines={ITEM_ROW_NAME_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColors[item.quality] }}>
              {item.name}
            </Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{meta}</Text>
            {mark ? (
              <View style={{ alignSelf: "flex-start", paddingTop: spacing.xs }}>
                <Chip label={mark} />
              </View>
            ) : null}
          </LinkRow>
        </View>
      )}
    </WowLink>
  );
}

export default memo(ItemRow);

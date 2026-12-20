import type { HerbVerdictGroup } from "@mygamingassistant/api-client/wow/types/gold/herbVerdictGroup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_ITEM_ICON_SIZE } from "../../../constants/wowGold";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

interface GoldHerbNameListProps {
  group: HerbVerdictGroup;
  /** The item id of each herb by name (the list's own rows), for its icon. */
  itemIds: ReadonlyMap<string, number>;
  /** The words before the herbs are drawn bold (the verdict) or plain (a zone's name). */
  isLeadStrong: boolean;
}

/** A sentence that names herbs ("Look for: Kingsblood, Liferoot."), each with its icon and a way into its details. */
export default function GoldHerbNameList({ group, itemIds, isLeadStrong }: GoldHerbNameListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const words = { fontSize: fontSize.md, color: colors.foreground } as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs }}>
      <Text style={{ ...words, fontWeight: isLeadStrong ? "600" : "400" }}>{group.lead.trimEnd()}</Text>
      {group.herbs.map((herb, index) => {
        const itemId = itemIds.get(herb);
        const isLast = index === group.herbs.length - 1;
        return (
          <View key={herb} style={{ flexDirection: "row", alignItems: "center" }}>
            {itemId === undefined ? <Text style={words}>{herb}</Text> : <ItemNameWithIcon isInline itemId={itemId} name={herb} size={GOLD_ITEM_ICON_SIZE} />}
            <Text style={words}>{isLast ? group.tail : ","}</Text>
          </View>
        );
      })}
    </View>
  );
}

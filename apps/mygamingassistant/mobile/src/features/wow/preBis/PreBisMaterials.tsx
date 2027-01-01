import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { CraftedReagent } from "@mygamingassistant/api-client/wow/types/itemPages/craftedReagent";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_ITEM_ICON_SIZE } from "../../../constants/wowPreBis";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** "Materials:" and a row per material: how many, its icon and its name, which opens the item. */
export default function PreBisMaterials({ reagents }: { reagents: readonly CraftedReagent[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{PRE_BIS_COPY.materials}</Text>
      {reagents.map((reagent) => (
        <View key={reagent.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{reagent.count}x</Text>
          <View style={{ flex: 1 }}>
            <ItemNameWithIcon itemId={reagent.id} name={reagent.name} size={PRE_BIS_ITEM_ICON_SIZE} weight="400" />
          </View>
        </View>
      ))}
    </View>
  );
}
